-- Cross-document synchronization across a student's files (application, visa, scholarship)
-- + milestone notifications ('file_completed', 'document_rejected') scoped by agency.

-- 1. Extend notifications.type check constraint
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in (
    'email_auto_applied',
    'email_to_check',
    'documents_requested',
    'deadline_3d',
    'deadline_1d',
    'ai_budget_80',
    'ai_paused_100',
    'daily_digest',
    'role_changed',
    'student_document_uploaded',
    'file_completed',
    'document_rejected'
  )
);

-- 2. Internal helper: notify active assigned employee + active agency director(s)
create or replace function public._notify_student_stakeholders(
  p_student_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_link text,
  p_is_important boolean,
  p_dedupe_prefix text,
  p_exclude_user_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency_id uuid;
  v_assigned_to uuid;
  v_recipient uuid;
  v_count integer := 0;
begin
  select s.agency_id, s.assigned_to
  into v_agency_id, v_assigned_to
  from public.students s
  where s.id = p_student_id;

  if v_agency_id is null then
    return 0;
  end if;

  for v_recipient in
    select distinct p.id
    from public.profiles p
    where p.agency_id = v_agency_id
      and p.is_active = true
      and (p.role = 'admin' or p.id = v_assigned_to)
      and (p_exclude_user_id is null or p.id <> p_exclude_user_id)
  loop
    insert into public.notifications (
      user_id, agency_id, student_id, type, title, body, link, is_important, dedupe_key
    ) values (
      v_recipient,
      v_agency_id,
      p_student_id,
      p_type,
      left(p_title, 290),
      left(p_body, 500),
      p_link,
      p_is_important,
      p_dedupe_prefix || ':' || v_recipient::text
    )
    on conflict (user_id, dedupe_key) do nothing;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public._notify_student_stakeholders(uuid, text, text, text, text, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public._notify_student_stakeholders(uuid, text, text, text, text, boolean, text, uuid) to service_role;

-- 3. Upgrade recompute_student_file_status to notify when a file becomes completed
create or replace function public.recompute_student_file_status(target_file_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file record;
  v_student record;
  total_required integer;
  unvalidated_required integer;
  target_status public.student_file_status;
  v_kind_label text;
begin
  select sf.id, sf.student_id, sf.kind, sf.status
  into v_file
  from public.student_files sf
  where sf.id = target_file_id;

  if not found or v_file.status = 'archived' then
    return;
  end if;

  select
    count(*) filter (where sd.is_required and sd.excluded_at is null),
    count(*) filter (where sd.is_required and sd.excluded_at is null and sd.status <> 'validated')
  into total_required, unvalidated_required
  from public.student_documents sd
  where sd.student_file_id = target_file_id;

  if total_required > 0 and unvalidated_required = 0 then
    target_status := 'completed';
  else
    target_status := 'open';
  end if;

  if v_file.status is distinct from target_status then
    update public.student_files
    set status = target_status,
        updated_at = now()
    where id = target_file_id;

    if v_file.status = 'open' and target_status = 'completed'
       and coalesce(current_setting('app.skip_milestone_notifications', true), '') <> 'on' then
      select s.first_name, s.last_name into v_student
      from public.students s where s.id = v_file.student_id;

      v_kind_label := case v_file.kind
        when 'visa' then 'Dossier visa prêt'
        when 'scholarship' then 'Dossier bourse complet'
        else 'Dossier complet'
      end;

      perform public._notify_student_stakeholders(
        v_file.student_id,
        'file_completed',
        v_kind_label || ' : ' || coalesce(v_student.first_name, '') || ' ' || coalesce(v_student.last_name, ''),
        'Toutes les pièces requises sont validées. Vous pouvez passer à l''étape suivante.',
        '/students/' || v_file.student_id::text,
        true,
        'file_completed:' || target_file_id::text || ':' || to_char(now(), 'YYYY-MM-DD-HH24')
      );
    end if;
  end if;

  if v_file.kind = 'application' then
    select s.status into v_student
    from public.students s
    where s.id = v_file.student_id;

    if found and v_student.status <> 'archived' and v_student.status is distinct from target_status then
      perform set_config('app.internal_student_status_update', 'on', true);
      update public.students
      set status = target_status,
          updated_at = now()
      where id = v_file.student_id;
      perform set_config('app.internal_student_status_update', 'off', true);
    end if;
  end if;
end;
$$;

-- 4. Helper: copy all files from source doc to target doc (reusing storage_path)
create or replace function public._copy_missing_file_links(p_source_doc_id uuid, p_target_doc_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_id uuid;
  v_inserted integer := 0;
begin
  select student_id into v_student_id from public.student_documents where id = p_target_doc_id;
  if v_student_id is null then return 0; end if;

  with copied as (
    insert into public.document_files (
      student_document_id, student_id, kind, original_name, storage_path, mime_type, size,
      uploaded_by, uploaded_by_student_id, reused_from_file_id
    )
    select
      p_target_doc_id,
      v_student_id,
      df.kind,
      df.original_name,
      df.storage_path,
      df.mime_type,
      df.size,
      df.uploaded_by,
      df.uploaded_by_student_id,
      coalesce(df.reused_from_file_id, df.id)
    from public.document_files df
    where df.student_document_id = p_source_doc_id
      and not exists (
        select 1 from public.document_files ex
        where ex.student_document_id = p_target_doc_id
          and ex.storage_path = df.storage_path
          and ex.kind = df.kind
      )
    returning id
  )
  select count(*) into v_inserted from copied;

  return v_inserted;
end;
$$;

revoke all on function public._copy_missing_file_links(uuid, uuid) from public, anon, authenticated;
grant execute on function public._copy_missing_file_links(uuid, uuid) to service_role;

-- 5. Helper: advance one sibling row safely obeying enforce_document_status_transition()
create or replace function public._align_sibling_doc_status(
  p_target_doc_id uuid,
  p_source_status public.document_status,
  p_rejection_reason text,
  p_rejection_visible boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.student_documents%rowtype;
  v_has_orig boolean;
  v_has_trans boolean;
begin
  select * into v_t from public.student_documents where id = p_target_doc_id for update;
  if not found or v_t.excluded_at is not null then return; end if;

  select
    exists (select 1 from public.document_files where student_document_id = v_t.id and kind = 'original'),
    exists (select 1 from public.document_files where student_document_id = v_t.id and kind = 'translation')
  into v_has_orig, v_has_trans;

  if p_source_status = 'rejected' then
    if v_t.status in ('received', 'translated', 'validated') then
      update public.student_documents
      set status = 'rejected',
          rejection_reason = coalesce(nullif(btrim(p_rejection_reason), ''), 'Document à corriger'),
          rejection_visible_to_student = coalesce(p_rejection_visible, false)
      where id = v_t.id;
    elsif v_t.status = 'missing' and v_has_orig then
      update public.student_documents set status = 'received' where id = v_t.id;
      update public.student_documents
      set status = 'rejected',
          rejection_reason = coalesce(nullif(btrim(p_rejection_reason), ''), 'Document à corriger'),
          rejection_visible_to_student = coalesce(p_rejection_visible, false)
      where id = v_t.id;
    elsif v_t.status = 'to_translate' and v_has_orig then
      update public.student_documents
      set status = 'rejected',
          rejection_reason = coalesce(nullif(btrim(p_rejection_reason), ''), 'Document à corriger'),
          rejection_visible_to_student = coalesce(p_rejection_visible, false)
      where id = v_t.id;
    elsif v_t.status = 'rejected' and (
      v_t.rejection_reason is distinct from p_rejection_reason
      or v_t.rejection_visible_to_student is distinct from p_rejection_visible
    ) then
      update public.student_documents
      set rejection_reason = coalesce(nullif(btrim(p_rejection_reason), ''), 'Document à corriger'),
          rejection_visible_to_student = coalesce(p_rejection_visible, false)
      where id = v_t.id;
    end if;
    return;
  end if;

  if p_source_status = 'received' and v_t.status in ('missing', 'rejected') and v_has_orig then
    update public.student_documents
    set status = 'received', rejection_reason = null, rejection_visible_to_student = false
    where id = v_t.id;
    return;
  end if;

  if p_source_status = 'to_translate' and v_t.needs_translation and v_has_orig then
    if v_t.status in ('missing', 'rejected') then
      update public.student_documents
      set status = 'received', rejection_reason = null, rejection_visible_to_student = false
      where id = v_t.id;
      v_t.status := 'received';
    end if;
    if v_t.status = 'received' then
      update public.student_documents set status = 'to_translate' where id = v_t.id;
    end if;
    return;
  end if;

  if p_source_status = 'translated' and v_has_orig and v_has_trans then
    if v_t.status in ('missing', 'rejected') then
      update public.student_documents
      set status = 'received', rejection_reason = null, rejection_visible_to_student = false
      where id = v_t.id;
      v_t.status := 'received';
    end if;
    if v_t.status = 'received' and v_t.needs_translation then
      update public.student_documents set status = 'to_translate' where id = v_t.id;
      v_t.status := 'to_translate';
    end if;
    if v_t.status = 'to_translate' then
      update public.student_documents set status = 'translated' where id = v_t.id;
    end if;
    return;
  end if;

  if p_source_status = 'validated' and v_has_orig and v_t.status <> 'validated' then
    if v_t.status in ('missing', 'rejected') then
      update public.student_documents
      set status = 'received', rejection_reason = null, rejection_visible_to_student = false
      where id = v_t.id;
      v_t.status := 'received';
    end if;
    if v_t.needs_translation then
      if v_has_trans then
        if v_t.status = 'received' then
          update public.student_documents set status = 'to_translate' where id = v_t.id;
          v_t.status := 'to_translate';
        end if;
        if v_t.status = 'to_translate' then
          update public.student_documents set status = 'translated' where id = v_t.id;
          v_t.status := 'translated';
        end if;
        if v_t.status = 'translated' then
          update public.student_documents set status = 'validated' where id = v_t.id;
        end if;
      elsif v_t.status = 'received' then
        update public.student_documents set status = 'to_translate' where id = v_t.id;
      end if;
    else
      if v_t.status in ('received', 'translated') then
        update public.student_documents set status = 'validated' where id = v_t.id;
      end if;
    end if;
  end if;
end;
$$;

revoke all on function public._align_sibling_doc_status(uuid, public.document_status, text, boolean) from public, anon, authenticated;
grant execute on function public._align_sibling_doc_status(uuid, public.document_status, text, boolean) to service_role;

-- 6. Trigger on document_files INSERT: propagate uploaded file to sibling student_documents
create or replace function public.sync_related_files_on_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src record;
  v_sib_id uuid;
begin
  if coalesce(current_setting('app.syncing_related_docs', true), '') = 'on' then
    return new;
  end if;

  select sd.id, sd.student_id, sd.document_type_id, coalesce(sd.year_label, '') as yr
  into v_src
  from public.student_documents sd
  where sd.id = new.student_document_id;
  if not found then return new; end if;

  perform set_config('app.syncing_related_docs', 'on', true);
  begin
    for v_sib_id in
      select sd.id
      from public.student_documents sd
      where sd.student_id = v_src.student_id
        and sd.document_type_id = v_src.document_type_id
        and coalesce(sd.year_label, '') = v_src.yr
        and sd.id <> v_src.id
        and sd.excluded_at is null
    loop
      perform public._copy_missing_file_links(v_src.id, v_sib_id);
      if new.kind = 'original' then
        perform public._align_sibling_doc_status(v_sib_id, 'received', null, false);
      elsif new.kind = 'translation' then
        perform public._align_sibling_doc_status(v_sib_id, 'translated', null, false);
      end if;
    end loop;
  exception when others then
    perform set_config('app.syncing_related_docs', 'off', true);
    raise;
  end;
  perform set_config('app.syncing_related_docs', 'off', true);

  return new;
end;
$$;

revoke all on function public.sync_related_files_on_insert() from public, anon, authenticated;
grant execute on function public.sync_related_files_on_insert() to service_role;

drop trigger if exists trg_sync_related_files_on_insert on public.document_files;
create trigger trg_sync_related_files_on_insert
  after insert on public.document_files
  for each row execute function public.sync_related_files_on_insert();

-- 7. Trigger on student_documents status/rejection change: sync siblings & notify on rejection
create or replace function public.sync_related_doc_status_on_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sib_id uuid;
  v_student record;
  v_doc_name text;
begin
  if coalesce(current_setting('app.syncing_related_docs', true), '') = 'on' then
    return new;
  end if;
  if new.status is not distinct from old.status
     and new.rejection_reason is not distinct from old.rejection_reason
     and new.rejection_visible_to_student is not distinct from old.rejection_visible_to_student then
    return new;
  end if;

  perform set_config('app.syncing_related_docs', 'on', true);
  begin
    for v_sib_id in
      select sd.id
      from public.student_documents sd
      where sd.student_id = new.student_id
        and sd.document_type_id = new.document_type_id
        and coalesce(sd.year_label, '') = coalesce(new.year_label, '')
        and sd.id <> new.id
        and sd.excluded_at is null
    loop
      perform public._copy_missing_file_links(new.id, v_sib_id);
      perform public._align_sibling_doc_status(
        v_sib_id,
        new.status,
        new.rejection_reason,
        new.rejection_visible_to_student
      );
    end loop;
  exception when others then
    perform set_config('app.syncing_related_docs', 'off', true);
    raise;
  end;
  perform set_config('app.syncing_related_docs', 'off', true);

  -- Notify the other agency stakeholder(s) when a document is newly rejected
  if new.status = 'rejected' and old.status is distinct from 'rejected' then
    select s.first_name, s.last_name into v_student from public.students s where s.id = new.student_id;
    select dt.name_fr into v_doc_name from public.document_types dt where dt.id = new.document_type_id;
    perform public._notify_student_stakeholders(
      new.student_id,
      'document_rejected',
      'Document rejeté : ' || coalesce(v_student.first_name, '') || ' ' || coalesce(v_student.last_name, '') || ' — ' || coalesce(v_doc_name, ''),
      coalesce(nullif(btrim(new.rejection_reason), ''), 'Document à corriger et renvoyer.'),
      '/students/' || new.student_id::text,
      true,
      'doc_rejected:' || new.id::text || ':' || to_char(now(), 'YYYY-MM-DD-HH24'),
      (select auth.uid())
    );
  end if;

  return new;
end;
$$;

revoke all on function public.sync_related_doc_status_on_update() from public, anon, authenticated;
grant execute on function public.sync_related_doc_status_on_update() to service_role;

drop trigger if exists trg_sync_related_doc_status_on_update on public.student_documents;
create trigger trg_sync_related_doc_status_on_update
  after update of status, rejection_reason, rejection_visible_to_student on public.student_documents
  for each row execute function public.sync_related_doc_status_on_update();

-- 8. Trigger on student_documents INSERT: inherit existing sibling files & status automatically
create or replace function public.sync_new_student_document_from_siblings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src record;
begin
  if coalesce(current_setting('app.syncing_related_docs', true), '') = 'on' then
    return new;
  end if;
  if new.excluded_at is not null or new.status <> 'missing' then
    return new;
  end if;

  select sd.id, sd.status, sd.rejection_reason, sd.rejection_visible_to_student
  into v_src
  from public.student_documents sd
  where sd.student_id = new.student_id
    and sd.document_type_id = new.document_type_id
    and coalesce(sd.year_label, '') = coalesce(new.year_label, '')
    and sd.id <> new.id
    and sd.excluded_at is null
    and exists (select 1 from public.document_files df where df.student_document_id = sd.id)
  order by case sd.status
    when 'rejected' then 0
    when 'validated' then 1
    when 'translated' then 2
    when 'to_translate' then 3
    when 'received' then 4
    else 5
  end
  limit 1;

  if not found then return new; end if;

  perform set_config('app.syncing_related_docs', 'on', true);
  begin
    perform public._copy_missing_file_links(v_src.id, new.id);
    perform public._align_sibling_doc_status(
      new.id,
      v_src.status,
      v_src.rejection_reason,
      v_src.rejection_visible_to_student
    );
  exception when others then
    perform set_config('app.syncing_related_docs', 'off', true);
    raise;
  end;
  perform set_config('app.syncing_related_docs', 'off', true);

  return new;
end;
$$;

revoke all on function public.sync_new_student_document_from_siblings() from public, anon, authenticated;
grant execute on function public.sync_new_student_document_from_siblings() to service_role;

drop trigger if exists trg_sync_new_student_document_from_siblings on public.student_documents;
create trigger trg_sync_new_student_document_from_siblings
  after insert on public.student_documents
  for each row execute function public.sync_new_student_document_from_siblings();

-- 9. One-time idempotent backfill so existing sibling rows (incl. demo student) are consistent immediately
do $$
declare
  v_src record;
  v_sib_id uuid;
begin
  perform set_config('app.syncing_related_docs', 'on', true);
  perform set_config('app.skip_milestone_notifications', 'on', true);
  for v_src in
    select distinct on (sd.student_id, sd.document_type_id, coalesce(sd.year_label, ''))
      sd.id, sd.student_id, sd.document_type_id, coalesce(sd.year_label, '') as yr,
      sd.status, sd.rejection_reason, sd.rejection_visible_to_student
    from public.student_documents sd
    where sd.excluded_at is null
      and exists (select 1 from public.document_files df where df.student_document_id = sd.id)
    order by sd.student_id, sd.document_type_id, coalesce(sd.year_label, ''),
      case sd.status
        when 'rejected' then 0
        when 'validated' then 1
        when 'translated' then 2
        when 'to_translate' then 3
        when 'received' then 4
        else 5
      end
  loop
    for v_sib_id in
      select sd.id
      from public.student_documents sd
      where sd.student_id = v_src.student_id
        and sd.document_type_id = v_src.document_type_id
        and coalesce(sd.year_label, '') = v_src.yr
        and sd.id <> v_src.id
        and sd.excluded_at is null
    loop
      perform public._copy_missing_file_links(v_src.id, v_sib_id);
      perform public._align_sibling_doc_status(
        v_sib_id,
        v_src.status,
        v_src.rejection_reason,
        v_src.rejection_visible_to_student
      );
    end loop;
  end loop;
  perform set_config('app.skip_milestone_notifications', 'off', true);
  perform set_config('app.syncing_related_docs', 'off', true);
end;
$$;
