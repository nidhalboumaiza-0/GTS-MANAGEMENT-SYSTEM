-- Module 14: Email inbox sync (emails, email_reads, sync_runs) + strict RLS

create table if not exists public.emails (
  id uuid primary key default gen_random_uuid(),
  imap_uid bigint,
  uid_validity bigint,
  message_id text not null unique,
  student_id uuid references public.students(id) on delete cascade,
  application_id uuid references public.applications(id) on delete set null,
  matched_by text,
  sender text not null,
  sender_name text,
  subject text not null default '',
  received_at timestamptz not null,
  body_text text,
  body_pruned_at timestamptz,
  attachments jsonb not null default '[]'::jsonb,
  is_restricted boolean not null default false,
  summary text,
  category text,
  deadline date,
  action_required text,
  urgency text,
  language text,
  extracted jsonb,
  confidence numeric(4, 3),
  model_used text,
  review_status text,
  ai_status text not null default 'pending' check (ai_status in ('pending', 'done', 'failed', 'skipped')),
  ai_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists emails_student_received_idx
  on public.emails (student_id, received_at desc)
  where student_id is not null;

create index if not exists emails_unmatched_received_idx
  on public.emails (received_at desc)
  where student_id is null and is_restricted = false;

create index if not exists emails_restricted_received_idx
  on public.emails (received_at desc)
  where is_restricted = true;

create index if not exists emails_retention_prune_idx
  on public.emails (received_at asc)
  where body_text is not null;

create trigger set_emails_updated_at
  before update on public.emails
  for each row execute function public.set_updated_at();

create table if not exists public.email_reads (
  id uuid primary key default gen_random_uuid(),
  email_id uuid not null references public.emails(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (email_id, user_id)
);

create index if not exists email_reads_user_email_idx
  on public.email_reads (user_id, email_id);

create table if not exists public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  uid_validity bigint,
  last_uid bigint,
  fetched integer not null default 0,
  matched integer not null default 0,
  unmatched integer not null default 0,
  restricted integer not null default 0,
  summarised integer not null default 0,
  failed integer not null default 0,
  pruned integer not null default 0,
  status text not null default 'running' check (status in ('running', 'completed', 'not_configured', 'failed')),
  error text,
  triggered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists sync_runs_started_idx
  on public.sync_runs (started_at desc);

alter table public.emails enable row level security;
alter table public.email_reads enable row level security;
alter table public.sync_runs enable row level security;

-- emails: active staff read non-restricted emails matched to a student; admins read all (including unmatched & restricted).
-- Writes go through service_role sync job and audited admin server actions only.
create policy emails_select_staff_or_admin
  on public.emails
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      public.is_active_staff()
      and not is_restricted
      and student_id is not null
      and exists (
        select 1 from public.students s where s.id = emails.student_id
      )
    )
  );

-- email_reads: active staff manage their own read markers only for emails they are permitted to view.
create policy email_reads_select_own
  on public.email_reads
  for select
  to authenticated
  using (
    public.is_active_staff()
    and user_id = (select auth.uid())
  );

create policy email_reads_insert_own
  on public.email_reads
  for insert
  to authenticated
  with check (
    public.is_active_staff()
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.emails e
       where e.id = email_reads.email_id
         and (public.is_admin() or (not e.is_restricted and e.student_id is not null))
    )
  );

create policy email_reads_delete_own
  on public.email_reads
  for delete
  to authenticated
  using (
    public.is_active_staff()
    and user_id = (select auth.uid())
  );

-- sync_runs: admin read-only; writes by service_role only.
create policy sync_runs_select_admin
  on public.sync_runs
  for select
  to authenticated
  using (public.is_admin());

-- Extend log_activity allow-list for Module 14 actions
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
    'email_attachment_viewed'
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
