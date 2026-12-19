-- Module 15 review fixes:
-- 1. Allow 'failed_final' and 'skipped_human' in emails.ai_status
-- 2. Guard undo_email_ai_change for applications when status changed after AI update

do $$
declare
  v_conname text;
begin
  for v_conname in
    select c.conname
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public'
       and t.relname = 'emails'
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) like '%ai_status%'
  loop
    execute format('alter table public.emails drop constraint %I', v_conname);
  end loop;
end;
$$;

alter table public.emails
  add constraint emails_ai_status_check
  check (ai_status in ('pending', 'done', 'failed', 'failed_final', 'skipped', 'skipped_human'));

drop index if exists public.emails_ai_pending_idx;
create index emails_ai_pending_idx
  on public.emails (received_at asc)
  where is_restricted = false
    and student_id is not null
    and ai_status in ('pending', 'failed')
    and coalesce(review_status, '') not in ('confirmed', 'ignored');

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

  if not public.can_edit_student(v_change.student_id) then
    raise exception 'Forbidden';
  end if;

  if v_change.undone_at is not null then
    return jsonb_build_object('already_undone', true, 'id', v_change.id);
  end if;

  select btrim(s.first_name || ' ' || s.last_name) into v_student_name
    from public.students s where s.id = v_change.student_id;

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
