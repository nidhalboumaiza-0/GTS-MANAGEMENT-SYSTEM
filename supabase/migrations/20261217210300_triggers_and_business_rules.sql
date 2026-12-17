-- Guard employee updates on profiles (cannot change own role or is_active)
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Only admins can change profile role';
    end if;
    if new.is_active is distinct from old.is_active then
      raise exception 'Only admins can change profile active state';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Keep students.search_text normalized and guard admin-only columns on update
create or replace function public.before_student_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if auth.uid() is not null and not public.is_admin() then
      if new.registered_on is distinct from old.registered_on then
        raise exception 'Only admins can change registered_on after creation';
      end if;
      if new.assigned_to is distinct from old.assigned_to then
        raise exception 'Only admins can reassign students';
      end if;
      if new.created_by is distinct from old.created_by then
        raise exception 'Cannot change created_by';
      end if;
      if new.status is distinct from old.status
         and coalesce(current_setting('app.internal_student_status_update', true), '') <> 'on' then
        raise exception 'Only admins or checklist triggers can change student status';
      end if;
    end if;
  end if;

  new.search_text := public.normalize_search_text(
    concat_ws(
      ' ',
      new.first_name,
      new.last_name,
      new.name_ar,
      new.phone,
      new.email,
      new.application_email,
      new.passport_number
    )
  );

  return new;
end;
$$;

create trigger trg_before_student_write
  before insert or update on public.students
  for each row execute function public.before_student_write();

-- Recompute student open/completed status automatically (Rule 7)
create or replace function public.recompute_student_status(target_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status public.student_file_status;
  total_required integer;
  unvalidated_required integer;
  target_status public.student_file_status;
begin
  select s.status into current_status
  from public.students s
  where s.id = target_student_id;

  if not found or current_status = 'archived' then
    return;
  end if;

  select
    count(*) filter (where sd.is_required),
    count(*) filter (where sd.is_required and sd.status <> 'validated')
  into total_required, unvalidated_required
  from public.student_documents sd
  where sd.student_id = target_student_id;

  if total_required > 0 and unvalidated_required = 0 then
    target_status := 'completed';
  else
    target_status := 'open';
  end if;

  if current_status is distinct from target_status then
    perform set_config('app.internal_student_status_update', 'on', true);
    update public.students
    set status = target_status,
        updated_at = now()
    where id = target_student_id;
    perform set_config('app.internal_student_status_update', 'off', true);
  end if;
end;
$$;

-- Create checklist on student insert; rebuild on country/level change (Rule 9)
create or replace function public.sync_student_checklist_from_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.student_documents (
      student_id,
      document_type_id,
      is_required,
      needs_translation,
      status
    )
    select
      new.id,
      r.document_type_id,
      true,
      r.needs_translation,
      'missing'
    from public.requirements r
    join public.document_types dt on dt.id = r.document_type_id
    where r.country_id = new.country_id
      and r.level_id = new.level_id
      and dt.is_active = true
    on conflict (student_id, document_type_id) do nothing;

    perform public.recompute_student_status(new.id);
    return new;
  end if;

  if tg_op = 'UPDATE' and (
    new.country_id is distinct from old.country_id
    or new.level_id is distinct from old.level_id
  ) then
    -- Upsert requirements for the new country/level, keeping existing files & statuses
    insert into public.student_documents (
      student_id,
      document_type_id,
      is_required,
      needs_translation,
      status
    )
    select
      new.id,
      r.document_type_id,
      true,
      r.needs_translation,
      'missing'
    from public.requirements r
    join public.document_types dt on dt.id = r.document_type_id
    where r.country_id = new.country_id
      and r.level_id = new.level_id
      and dt.is_active = true
    on conflict (student_id, document_type_id) do update
      set is_required = true,
          needs_translation = excluded.needs_translation,
          updated_at = now();

    -- Remove empty missing rows no longer required; keep non-missing or file-bearing rows as optional
    delete from public.student_documents sd
    where sd.student_id = new.id
      and sd.status = 'missing'
      and not exists (
        select 1 from public.document_files df
        where df.student_document_id = sd.id
      )
      and not exists (
        select 1
        from public.requirements r
        join public.document_types dt on dt.id = r.document_type_id
        where r.country_id = new.country_id
          and r.level_id = new.level_id
          and r.document_type_id = sd.document_type_id
          and dt.is_active = true
      );

    update public.student_documents sd
    set is_required = false,
        updated_at = now()
    where sd.student_id = new.id
      and sd.is_required = true
      and not exists (
        select 1
        from public.requirements r
        join public.document_types dt on dt.id = r.document_type_id
        where r.country_id = new.country_id
          and r.level_id = new.level_id
          and r.document_type_id = sd.document_type_id
          and dt.is_active = true
      );

    perform public.recompute_student_status(new.id);
  end if;

  return new;
end;
$$;

create trigger trg_sync_student_checklist
  after insert or update of country_id, level_id on public.students
  for each row execute function public.sync_student_checklist_from_student();

-- Apply requirement changes to open files only (Rule 8)
create or replace function public.sync_open_files_on_requirement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected_student record;
begin
  if tg_op = 'INSERT' or tg_op = 'UPDATE' then
    insert into public.student_documents (
      student_id,
      document_type_id,
      is_required,
      needs_translation,
      status
    )
    select
      s.id,
      new.document_type_id,
      true,
      new.needs_translation,
      'missing'
    from public.students s
    join public.document_types dt on dt.id = new.document_type_id
    where s.country_id = new.country_id
      and s.level_id = new.level_id
      and s.status = 'open'
      and dt.is_active = true
    on conflict (student_id, document_type_id) do update
      set is_required = true,
          needs_translation = excluded.needs_translation,
          updated_at = now();

    for affected_student in
      select s.id
      from public.students s
      where s.country_id = new.country_id
        and s.level_id = new.level_id
        and s.status = 'open'
    loop
      perform public.recompute_student_status(affected_student.id);
    end loop;

    return new;
  end if;

  if tg_op = 'DELETE' then
    update public.student_documents sd
    set is_required = false,
        updated_at = now()
    from public.students s
    where sd.student_id = s.id
      and s.country_id = old.country_id
      and s.level_id = old.level_id
      and s.status = 'open'
      and sd.document_type_id = old.document_type_id
      and sd.is_required = true;

    for affected_student in
      select s.id
      from public.students s
      where s.country_id = old.country_id
        and s.level_id = old.level_id
        and s.status = 'open'
    loop
      perform public.recompute_student_status(affected_student.id);
    end loop;

    return old;
  end if;

  return null;
end;
$$;

create trigger trg_sync_requirements_to_open_students
  after insert or update or delete on public.requirements
  for each row execute function public.sync_open_files_on_requirement_change();

-- Reject forbidden document status changes (Rule 6)
create or replace function public.enforce_document_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed boolean := false;
begin
  if new.status = old.status then
    return new;
  end if;

  if old.status = 'missing' and new.status = 'received' then
    allowed := true;
  elsif old.status = 'received' and new.status = 'validated' and not new.needs_translation then
    allowed := true;
  elsif old.status = 'received' and new.status = 'to_translate' and new.needs_translation then
    allowed := true;
  elsif old.status = 'received' and new.status = 'rejected' then
    allowed := true;
  elsif old.status = 'to_translate' and new.status = 'translated' then
    allowed := true;
  elsif old.status = 'translated' and new.status in ('validated', 'rejected') then
    allowed := true;
  elsif old.status = 'rejected' and new.status = 'received' then
    allowed := true;
  elsif old.status = 'validated' and new.status = 'rejected' then
    allowed := true;
  end if;

  if not allowed then
    raise exception 'Forbidden document status transition from % to % (needs_translation=%)',
      old.status, new.status, new.needs_translation;
  end if;

  if new.status <> 'rejected' then
    new.rejection_reason := null;
  end if;

  new.status_changed_at := now();
  return new;
end;
$$;

create trigger trg_enforce_document_status_transition
  before update of status on public.student_documents
  for each row execute function public.enforce_document_status_transition();

-- Recompute student status when student_documents change (Rule 7)
create or replace function public.on_student_document_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_student_status(old.student_id);
    return old;
  end if;

  perform public.recompute_student_status(new.student_id);
  return new;
end;
$$;

create trigger trg_recompute_student_status_from_docs
  after insert or update of status, is_required or delete on public.student_documents
  for each row execute function public.on_student_document_change();

-- Activity logging (no sensitive values)
create or replace function public.log_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_action text;
  v_entity_id uuid;
  v_details jsonb := '{}'::jsonb;
begin
  if tg_table_name = 'students' then
    if tg_op = 'INSERT' then
      v_action := 'student_created';
      v_entity_id := new.id;
      v_details := jsonb_build_object(
        'country_id', new.country_id,
        'level_id', new.level_id,
        'assigned_to', new.assigned_to,
        'status', new.status,
        'registered_on', new.registered_on
      );
    elsif tg_op = 'UPDATE' then
      v_action := 'student_updated';
      v_entity_id := new.id;
      v_details := jsonb_build_object(
        'old_status', old.status,
        'new_status', new.status,
        'country_id', new.country_id,
        'level_id', new.level_id,
        'assigned_to', new.assigned_to
      );
    elsif tg_op = 'DELETE' then
      v_action := 'student_deleted';
      v_entity_id := old.id;
      v_details := jsonb_build_object(
        'country_id', old.country_id,
        'level_id', old.level_id
      );
    end if;

  elsif tg_table_name = 'student_documents' then
    if tg_op = 'UPDATE' and old.status is distinct from new.status then
      v_action := 'document_status_changed';
      v_entity_id := new.id;
      v_details := jsonb_build_object(
        'student_id', new.student_id,
        'document_type_id', new.document_type_id,
        'old_status', old.status,
        'new_status', new.status
      );
    else
      return coalesce(new, old);
    end if;

  elsif tg_table_name = 'document_files' then
    if tg_op = 'INSERT' then
      v_action := 'document_file_uploaded';
      v_entity_id := new.id;
      v_details := jsonb_build_object(
        'student_id', new.student_id,
        'student_document_id', new.student_document_id,
        'kind', new.kind,
        'mime_type', new.mime_type,
        'size', new.size
      );
    elsif tg_op = 'DELETE' then
      v_action := 'document_file_deleted';
      v_entity_id := old.id;
      v_details := jsonb_build_object(
        'student_id', old.student_id,
        'student_document_id', old.student_document_id,
        'kind', old.kind
      );
    else
      return coalesce(new, old);
    end if;

  elsif tg_table_name = 'requirements' then
    v_entity_id := coalesce(new.id, old.id);
    v_action := 'requirement_' || lower(tg_op);
    v_details := jsonb_build_object(
      'country_id', coalesce(new.country_id, old.country_id),
      'level_id', coalesce(new.level_id, old.level_id),
      'document_type_id', coalesce(new.document_type_id, old.document_type_id),
      'needs_translation', coalesce(new.needs_translation, old.needs_translation)
    );

  elsif tg_table_name = 'profiles' then
    v_entity_id := coalesce(new.id, old.id);
    v_action := 'profile_' || lower(tg_op);
    v_details := jsonb_build_object(
      'role', coalesce(new.role, old.role),
      'is_active', coalesce(new.is_active, old.is_active)
    );

  else
    return coalesce(new, old);
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (v_actor, v_action, tg_table_name, v_entity_id, v_details);

  return coalesce(new, old);
end;
$$;

create trigger trg_log_students
  after insert or update or delete on public.students
  for each row execute function public.log_activity_event();

create trigger trg_log_student_documents
  after update of status on public.student_documents
  for each row execute function public.log_activity_event();

create trigger trg_log_document_files
  after insert or delete on public.document_files
  for each row execute function public.log_activity_event();

create trigger trg_log_requirements
  after insert or update or delete on public.requirements
  for each row execute function public.log_activity_event();

create trigger trg_log_profiles
  after insert or update on public.profiles
  for each row execute function public.log_activity_event();
