-- Module 15: Email AI understanding, automatic updates, tasks, and notifications
-- Tables: email_ai_changes, student_tasks, notifications
-- Extensions: emails AI tracking columns, student_files.ai_status_note, atomic AI apply & undo RPCs

-- 1. Extend emails with AI attempt tracking, proposed changes, dismiss reason, and processed timestamp
alter table public.emails
  add column if not exists ai_attempts integer not null default 0 check (ai_attempts >= 0),
  add column if not exists last_error text,
  add column if not exists dismiss_reason text,
  add column if not exists ai_processed_at timestamptz,
  add column if not exists proposed_changes jsonb not null default '[]'::jsonb;

create index if not exists emails_ai_pending_idx
  on public.emails (received_at asc)
  where is_restricted = false and student_id is not null and ai_status in ('pending', 'failed');

create index if not exists emails_to_check_idx
  on public.emails (received_at desc)
  where is_restricted = false and review_status = 'to_check';

-- 2. Extend student_files with optional AI visa status note
alter table public.student_files
  add column if not exists ai_status_note text;

-- 3. Student tasks (created manually by staff or automatically by email AI)
create table if not exists public.student_tasks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  application_id uuid references public.applications(id) on delete set null,
  source_email_id uuid references public.emails(id) on delete set null,
  task_type text not null default 'general'
    check (task_type in ('documents_requested', 'payment_requested', 'deadline', 'interview', 'visa_followup', 'refund', 'general')),
  title text not null check (char_length(btrim(title)) > 0 and char_length(title) <= 500),
  metadata jsonb not null default '{}'::jsonb,
  due_date date,
  reminder_3d_sent_at timestamptz,
  reminder_1d_sent_at timestamptz,
  created_by_ai boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  done_by uuid references public.profiles(id) on delete set null,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists student_tasks_student_idx
  on public.student_tasks (student_id, done_at asc, due_date asc nulls last, created_at desc);

create index if not exists student_tasks_due_open_idx
  on public.student_tasks (due_date asc)
  where done_at is null and due_date is not null;

create trigger set_student_tasks_updated_at
  before update on public.student_tasks
  for each row execute function public.set_updated_at();

create or replace function public.protect_student_tasks_ai_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' then
    if new.created_by_ai is distinct from old.created_by_ai
       or new.source_email_id is distinct from old.source_email_id
       or new.created_by is distinct from old.created_by
       or new.student_id is distinct from old.student_id then
      raise exception 'Cannot modify protected task origin fields';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_protect_student_tasks_ai_fields
  before update on public.student_tasks
  for each row execute function public.protect_student_tasks_ai_fields();

-- 4. Email AI changes audit + Undo ledger
create table if not exists public.email_ai_changes (
  id uuid primary key default gen_random_uuid(),
  email_id uuid not null references public.emails(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  entity text not null check (entity in ('applications', 'student_tasks', 'student_files')),
  entity_id uuid not null,
  field text not null check (char_length(btrim(field)) > 0),
  before_value jsonb,
  after_value jsonb,
  confidence numeric(4, 3) not null check (confidence >= 0 and confidence <= 1),
  model text not null,
  applied_by text not null default 'ai' check (applied_by in ('ai', 'staff')),
  applied_by_user_id uuid references public.profiles(id) on delete set null,
  applied_at timestamptz not null default now(),
  undone_by uuid references public.profiles(id) on delete set null,
  undone_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists email_ai_changes_email_idx
  on public.email_ai_changes (email_id, applied_at desc);

create index if not exists email_ai_changes_student_idx
  on public.email_ai_changes (student_id, applied_at desc);

-- 5. Notifications (strictly per recipient user_id)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  email_id uuid references public.emails(id) on delete cascade,
  task_id uuid references public.student_tasks(id) on delete cascade,
  type text not null check (
    type in (
      'email_auto_applied',
      'email_to_check',
      'documents_requested',
      'deadline_3d',
      'deadline_1d',
      'ai_budget_80',
      'ai_paused_100',
      'daily_digest'
    )
  ),
  title text not null check (char_length(btrim(title)) > 0 and char_length(title) <= 300),
  body text,
  link text not null,
  is_important boolean not null default false,
  read_at timestamptz,
  dedupe_key text,
  created_at timestamptz not null default now()
);

create unique index if not exists notifications_user_dedupe_uidx
  on public.notifications (user_id, dedupe_key)
  where dedupe_key is not null;

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create or replace function public.protect_notification_immutable_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' then
    if new.user_id is distinct from old.user_id
       or new.student_id is distinct from old.student_id
       or new.email_id is distinct from old.email_id
       or new.task_id is distinct from old.task_id
       or new.type is distinct from old.type
       or new.title is distinct from old.title
       or new.body is distinct from old.body
       or new.link is distinct from old.link
       or new.is_important is distinct from old.is_important
       or new.dedupe_key is distinct from old.dedupe_key
       or new.created_at is distinct from old.created_at then
      raise exception 'Only notification read_at can be modified by users';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_protect_notification_immutable_fields
  before update on public.notifications
  for each row execute function public.protect_notification_immutable_fields();

-- 6. RLS policies
alter table public.student_tasks enable row level security;
alter table public.email_ai_changes enable row level security;
alter table public.notifications enable row level security;

-- student_tasks: active staff read all students' tasks; edits follow can_edit_student and cannot forge created_by_ai
create policy student_tasks_select_active_staff
  on public.student_tasks
  for select
  to authenticated
  using (
    public.is_active_staff()
    and exists (
      select 1 from public.students s where s.id = student_tasks.student_id
    )
  );

create policy student_tasks_insert_human
  on public.student_tasks
  for insert
  to authenticated
  with check (
    public.can_edit_student(student_id)
    and created_by_ai = false
    and source_email_id is null
    and created_by = (select auth.uid())
  );

create policy student_tasks_update_editable
  on public.student_tasks
  for update
  to authenticated
  using (public.can_edit_student(student_id))
  with check (public.can_edit_student(student_id));

create policy student_tasks_delete_editable
  on public.student_tasks
  for delete
  to authenticated
  using (public.can_edit_student(student_id));

-- email_ai_changes: active staff read only; writes via service_role and audited undo RPC only
create policy email_ai_changes_select_active_staff
  on public.email_ai_changes
  for select
  to authenticated
  using (
    public.is_active_staff()
    and exists (
      select 1 from public.students s where s.id = email_ai_changes.student_id
    )
  );

-- notifications: strictly own rows only; reads and marking read_at
create policy notifications_select_own
  on public.notifications
  for select
  to authenticated
  using (
    public.is_active_staff()
    and user_id = (select auth.uid())
  );

create policy notifications_update_own
  on public.notifications
  for update
  to authenticated
  using (
    public.is_active_staff()
    and user_id = (select auth.uid())
  )
  with check (
    public.is_active_staff()
    and user_id = (select auth.uid())
  );

-- 7. Avoid duplicate audit rows when AI updates applications via dedicated helper
create or replace function public.log_applications_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_action text;
  v_student_id uuid;
  v_student_name text;
  v_univ_name text;
  v_prog_name text;
  v_changes jsonb := '{}'::jsonb;
  v_details jsonb := '{}'::jsonb;
begin
  if current_setting('app.skip_app_audit', true) = '1' then
    return coalesce(new, old);
  end if;

  if tg_table_name = 'applications' then
    v_student_id := coalesce(new.student_id, old.student_id);
    select btrim(s.first_name || ' ' || s.last_name) into v_student_name from public.students s where s.id = v_student_id;
    select u.name into v_univ_name from public.universities u where u.id = coalesce(new.university_id, old.university_id);
    if coalesce(new.program_id, old.program_id) is not null then
      select p.name into v_prog_name from public.university_programs p where p.id = coalesce(new.program_id, old.program_id);
    end if;

    v_details := jsonb_build_object(
      'student_name', v_student_name,
      'university_id', coalesce(new.university_id, old.university_id),
      'university_name', v_univ_name,
      'program_id', coalesce(new.program_id, old.program_id),
      'program_name', v_prog_name,
      'status', coalesce(new.status, old.status)
    );

    if tg_op = 'INSERT' then
      v_action := 'application_created';
      v_changes := jsonb_build_object(
        'status', jsonb_build_object('before', null, 'after', new.status),
        'applied_on', jsonb_build_object('before', null, 'after', new.applied_on),
        'is_free', jsonb_build_object('before', null, 'after', new.is_free)
      );
      if new.expected_fee_amount is not null then
        v_changes := v_changes || jsonb_build_object(
          'expected_fee_amount', jsonb_build_object('before', null, 'after', new.expected_fee_amount),
          'expected_fee_currency', jsonb_build_object('before', null, 'after', new.expected_fee_currency)
        );
      end if;
    elsif tg_op = 'UPDATE' then
      if old.status is distinct from new.status then
        v_changes := v_changes || jsonb_build_object('status', jsonb_build_object('before', old.status, 'after', new.status));
      end if;
      if old.program_id is distinct from new.program_id then
        v_changes := v_changes || jsonb_build_object('program_id', jsonb_build_object('before', old.program_id, 'after', new.program_id));
      end if;
      if old.platform_id is distinct from new.platform_id then
        v_changes := v_changes || jsonb_build_object('platform_id', jsonb_build_object('before', old.platform_id, 'after', new.platform_id));
      end if;
      if old.applied_on is distinct from new.applied_on then
        v_changes := v_changes || jsonb_build_object('applied_on', jsonb_build_object('before', old.applied_on, 'after', new.applied_on));
      end if;
      if old.is_free is distinct from new.is_free then
        v_changes := v_changes || jsonb_build_object('is_free', jsonb_build_object('before', old.is_free, 'after', new.is_free));
      end if;
      if old.expected_fee_amount is distinct from new.expected_fee_amount then
        v_changes := v_changes || jsonb_build_object('expected_fee_amount', jsonb_build_object('before', old.expected_fee_amount, 'after', new.expected_fee_amount));
      end if;
      if old.expected_fee_currency is distinct from new.expected_fee_currency then
        v_changes := v_changes || jsonb_build_object('expected_fee_currency', jsonb_build_object('before', old.expected_fee_currency, 'after', new.expected_fee_currency));
      end if;
      if old.note is distinct from new.note then
        v_changes := v_changes || jsonb_build_object('note', jsonb_build_object('before', old.note, 'after', new.note));
      end if;
      if v_changes = '{}'::jsonb then
        return new;
      end if;
      v_action := case when old.status is distinct from new.status then 'application_status_changed' else 'application_updated' end;
      v_details := v_details || jsonb_build_object('old_status', old.status, 'new_status', new.status);
    elsif tg_op = 'DELETE' then
      v_action := 'application_deleted';
      v_changes := jsonb_build_object('status', jsonb_build_object('before', old.status, 'after', null));
    end if;

    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (v_actor, v_action, 'applications', coalesce(new.id, old.id), v_student_id, v_changes, v_details);

  elsif tg_table_name = 'application_fees' then
    v_student_id := coalesce(new.student_id, old.student_id);
    select btrim(s.first_name || ' ' || s.last_name) into v_student_name from public.students s where s.id = v_student_id;
    select u.name into v_univ_name
    from public.applications a
    join public.universities u on u.id = a.university_id
    where a.id = coalesce(new.application_id, old.application_id);

    v_details := jsonb_build_object(
      'student_name', v_student_name,
      'application_id', coalesce(new.application_id, old.application_id),
      'university_name', v_univ_name,
      'amount', coalesce(new.amount, old.amount),
      'currency', coalesce(new.currency, old.currency),
      'paid_on', coalesce(new.paid_on, old.paid_on)
    );

    if tg_op = 'INSERT' then
      v_action := 'application_fee_recorded';
      v_changes := jsonb_build_object(
        'amount', jsonb_build_object('before', null, 'after', new.amount),
        'currency', jsonb_build_object('before', null, 'after', new.currency)
      );
    elsif tg_op = 'UPDATE' then
      v_action := 'application_fee_updated';
      if old.amount is distinct from new.amount then
        v_changes := v_changes || jsonb_build_object('amount', jsonb_build_object('before', old.amount, 'after', new.amount));
      end if;
      if old.receipt_path is distinct from new.receipt_path then
        v_changes := v_changes || jsonb_build_object('receipt_path', jsonb_build_object('before', old.receipt_path, 'after', new.receipt_path));
      end if;
      if v_changes = '{}'::jsonb then return new; end if;
    elsif tg_op = 'DELETE' then
      v_action := 'application_fee_deleted';
      v_changes := jsonb_build_object('amount', jsonb_build_object('before', old.amount, 'after', null));
    end if;

    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (v_actor, v_action, 'application_fees', coalesce(new.id, old.id), v_student_id, v_changes, v_details);

  elsif tg_table_name = 'student_payments' then
    v_student_id := coalesce(new.student_id, old.student_id);
    select btrim(s.first_name || ' ' || s.last_name) into v_student_name from public.students s where s.id = v_student_id;

    v_details := jsonb_build_object(
      'student_name', v_student_name,
      'amount', coalesce(new.amount, old.amount),
      'currency', coalesce(new.currency, old.currency),
      'received_on', coalesce(new.received_on, old.received_on)
    );

    if tg_op = 'INSERT' then
      v_action := 'student_payment_recorded';
      v_changes := jsonb_build_object(
        'amount', jsonb_build_object('before', null, 'after', new.amount),
        'currency', jsonb_build_object('before', null, 'after', new.currency)
      );
    elsif tg_op = 'UPDATE' then
      v_action := 'student_payment_updated';
      v_changes := jsonb_build_object('amount', jsonb_build_object('before', old.amount, 'after', new.amount));
    elsif tg_op = 'DELETE' then
      v_action := 'student_payment_deleted';
      v_changes := jsonb_build_object('amount', jsonb_build_object('before', old.amount, 'after', null));
    end if;

    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (v_actor, v_action, 'student_payments', coalesce(new.id, old.id), v_student_id, v_changes, v_details);
  end if;

  return coalesce(new, old);
end;
$$;

-- 8. Server-only RPC for AI application status updates (single clean AI-badged audit log entry)
create or replace function public.ai_apply_application_status(
  p_application_id uuid,
  p_new_status text,
  p_email_id uuid,
  p_confidence numeric,
  p_model text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app record;
  v_student_name text;
  v_univ_name text;
  v_change_id uuid;
begin
  if p_new_status not in ('preparing', 'submitted', 'accepted', 'refused', 'withdrawn') then
    raise exception 'Invalid application status: %', p_new_status;
  end if;

  select a.id, a.student_id, a.university_id, a.status
    into v_app
    from public.applications a
   where a.id = p_application_id
     for update;

  if v_app.id is null then
    raise exception 'Application not found';
  end if;

  if v_app.status is not distinct from p_new_status then
    return null;
  end if;

  select btrim(s.first_name || ' ' || s.last_name) into v_student_name
    from public.students s where s.id = v_app.student_id;
  select u.name into v_univ_name
    from public.universities u where u.id = v_app.university_id;

  perform set_config('app.skip_app_audit', '1', true);
  update public.applications
     set status = p_new_status
   where id = p_application_id;
  perform set_config('app.skip_app_audit', '0', true);

  insert into public.email_ai_changes (
    email_id,
    student_id,
    entity,
    entity_id,
    field,
    before_value,
    after_value,
    confidence,
    model,
    applied_by
  )
  values (
    p_email_id,
    v_app.student_id,
    'applications',
    v_app.id,
    'status',
    to_jsonb(v_app.status),
    to_jsonb(p_new_status),
    p_confidence,
    p_model,
    'ai'
  )
  returning id into v_change_id;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    null,
    'email_ai_auto_applied',
    'applications',
    v_app.id,
    v_app.student_id,
    jsonb_build_object('status', jsonb_build_object('before', v_app.status, 'after', p_new_status)),
    jsonb_build_object(
      'by_ai', true,
      'email_id', p_email_id,
      'ai_change_id', v_change_id,
      'confidence', p_confidence,
      'model', p_model,
      'student_name', v_student_name,
      'university_id', v_app.university_id,
      'university_name', v_univ_name,
      'old_status', v_app.status,
      'new_status', p_new_status
    )
  );

  return v_change_id;
end;
$$;

revoke all on function public.ai_apply_application_status(uuid, text, uuid, numeric, text) from public, anon, authenticated;
grant execute on function public.ai_apply_application_status(uuid, text, uuid, numeric, text) to service_role;

-- 9. Undo RPC for AI changes (authenticated users with can_edit_student permission)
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

-- 10. Extend log_activity allow-list for human review and task actions
create or replace function public.log_activity(
  p_action text,
  p_entity text,
  p_entity_id uuid default null,
  p_details jsonb default '{}'::jsonb,
  p_student_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  if p_action not in (
    'file_download',
    'file_view',
    'fee_receipt_view',
    'fee_receipt_download',
    'export',
    'sign_in',
    'sign_out',
    'password_changed',
    'password_reset',
    'university_import',
    'university_merge',
    'document_file_reused',
    'document_year_added',
    'visa_scholarship_reported',
    'student_photo_added',
    'student_photo_updated',
    'student_photo_deleted',
    'ai_budget_warning_80',
    'ai_budget_paused_100',
    'ai_budget_resumed',
    'email_assigned',
    'email_sync_run',
    'email_retention_pruned',
    'email_attachment_viewed',
    'email_ai_undone',
    'email_ai_accepted',
    'email_ai_dismissed',
    'student_task_created',
    'student_task_completed',
    'student_task_reopened',
    'student_task_deleted'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_action in (
    'university_import',
    'university_merge',
    'ai_budget_resumed',
    'email_assigned',
    'email_sync_run',
    'email_retention_pruned'
  ) and not public.is_admin() then
    raise exception 'Only admins can log %', p_action;
  end if;

  if p_entity is null or btrim(p_entity) = '' then
    raise exception 'Entity is required';
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    p_action,
    btrim(p_entity),
    p_entity_id,
    p_student_id,
    '{}'::jsonb,
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_activity(text, text, uuid, jsonb, uuid) from public;
grant execute on function public.log_activity(text, text, uuid, jsonb, uuid) to authenticated;
