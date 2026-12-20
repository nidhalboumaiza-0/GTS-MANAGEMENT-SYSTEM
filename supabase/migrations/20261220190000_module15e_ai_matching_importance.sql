-- Module 15E: AI student matching for unmatched emails + importance score (1-5)

alter table public.emails
  add column if not exists importance smallint check (importance between 1 and 5),
  add column if not exists importance_reason text,
  add column if not exists ai_match_status text not null default 'pending'
    check (ai_match_status in ('pending', 'matched', 'candidates', 'none', 'failed', 'failed_final')),
  add column if not exists ai_match_attempts integer not null default 0,
  add column if not exists ai_match_candidates jsonb not null default '[]'::jsonb,
  add column if not exists ai_match_error text;

create index if not exists emails_unmatched_match_pending_idx
  on public.emails (received_at asc)
  where student_id is null and is_restricted = false and ai_match_status in ('pending', 'failed');

create index if not exists emails_importance_idx
  on public.emails (importance desc nulls last, received_at desc);

-- Allow email_ai_changes to record AI student-link changes ('emails' entity)
alter table public.email_ai_changes
  drop constraint if exists email_ai_changes_entity_check;

alter table public.email_ai_changes
  add constraint email_ai_changes_entity_check
  check (entity in ('applications', 'student_tasks', 'student_files', 'university_contacts', 'universities', 'emails'));

-- Update undo_email_ai_change to also undo AI student links ('emails' / 'student_id')
create or replace function public.undo_email_ai_change(p_change_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_change record;
  v_student_name text;
  v_prev_status text;
  v_after_status text;
  v_current_app_status text;
  v_prev_note text;
  v_contact record;
  v_added_domain text;
  v_univ_domains text[];
  v_current_student_id uuid;
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  select * into v_change
    from public.email_ai_changes c
   where c.id = p_change_id
     for update;

  if v_change.id is null then
    raise exception 'AI change not found';
  end if;

  if v_change.entity in ('applications', 'student_tasks', 'student_files', 'emails') then
    if not public.is_admin()
       and (v_change.student_id is null or not public.can_edit_student(v_change.student_id)) then
      raise exception 'Forbidden';
    end if;
  else
    if not public.is_admin()
       and (v_change.student_id is null or not public.can_edit_student(v_change.student_id)) then
      raise exception 'Forbidden';
    end if;
  end if;

  if v_change.undone_at is not null then
    return jsonb_build_object('already_undone', true, 'id', v_change.id);
  end if;

  if v_change.student_id is not null then
    select btrim(s.first_name || ' ' || s.last_name) into v_student_name
      from public.students s where s.id = v_change.student_id;
  end if;

  if v_change.entity = 'applications' and v_change.field = 'status' then
    v_prev_status := v_change.before_value #>> '{}';
    v_after_status := v_change.after_value #>> '{}';

    select a.status into v_current_app_status
      from public.applications a
     where a.id = v_change.entity_id
       for update;

    if v_current_app_status is distinct from v_after_status then
      raise exception 'Changed since AI update';
    end if;

    if v_prev_status is not null then
      perform set_config('app.skip_app_audit', '1', true);
      update public.applications
         set status = v_prev_status
       where id = v_change.entity_id;
      perform set_config('app.skip_app_audit', '0', true);
    end if;

  elsif v_change.entity = 'emails' and v_change.field = 'student_id' then
    select e.student_id into v_current_student_id
      from public.emails e
     where e.id = v_change.entity_id
       for update;

    if v_current_student_id is distinct from (v_change.after_value #>> '{}')::uuid then
      raise exception 'Changed since AI update';
    end if;

    update public.emails
       set student_id = null,
           application_id = null,
           matched_by = null,
           ai_match_status = 'candidates',
           review_status = null
     where id = v_change.entity_id;

  elsif v_change.entity = 'student_files' and v_change.field = 'ai_status_note' then
    v_prev_note := case when v_change.before_value is null or jsonb_typeof(v_change.before_value) = 'null'
                        then null
                        else v_change.before_value #>> '{}' end;
    update public.student_files
       set ai_status_note = v_prev_note
     where id = v_change.entity_id;

  elsif v_change.entity = 'student_tasks' then
    delete from public.student_tasks
     where id = v_change.entity_id
       and student_id = v_change.student_id;

  elsif v_change.entity = 'university_contacts' and v_change.field = 'created' then
    select id, is_active, created_by_ai into v_contact
      from public.university_contacts
     where id = v_change.entity_id
       for update;
    if v_contact.id is null or not v_contact.is_active or not v_contact.created_by_ai then
      raise exception 'Changed since AI update';
    end if;
    delete from public.university_contacts where id = v_change.entity_id;

  elsif v_change.entity = 'universities' and v_change.field = 'email_domains' then
    v_added_domain := v_change.after_value #>> '{}';
    select email_domains into v_univ_domains
      from public.universities
     where id = v_change.entity_id
       for update;
    if v_added_domain is null or not (v_added_domain = any(coalesce(v_univ_domains, '{}'))) then
      raise exception 'Changed since AI update';
    end if;
    update public.universities
       set email_domains = array_remove(email_domains, v_added_domain)
     where id = v_change.entity_id;
  end if;

  update public.email_ai_changes
     set undone_by = v_uid,
         undone_at = now()
   where id = v_change.id;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    'email_ai_undone',
    v_change.entity,
    v_change.entity_id,
    v_change.student_id,
    jsonb_build_object(v_change.field, jsonb_build_object('before', v_change.after_value, 'after', v_change.before_value)),
    jsonb_build_object(
      'email_id', v_change.email_id,
      'ai_change_id', v_change.id,
      'student_name', v_student_name,
      'undone_entity', v_change.entity,
      'undone_field', v_change.field
    )
  );

  return jsonb_build_object('ok', true, 'id', v_change.id);
end;
$$;

revoke all on function public.undo_email_ai_change(uuid) from public, anon;
grant execute on function public.undo_email_ai_change(uuid) to authenticated;
