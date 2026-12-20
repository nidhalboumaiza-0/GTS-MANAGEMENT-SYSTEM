-- Step 1: Database speed pass — justified indexes + full-text search index for Module 16

-- 1. Composite index for students list filtered by assigned_to & sorted by registration date
create index if not exists idx_students_assigned_registered_order
  on public.students (assigned_to, registered_on desc, created_at desc);

-- 2. Passport lookup index (Step 0 scalable candidate matching)
create index if not exists idx_students_passport_number
  on public.students (passport_number)
  where passport_number is not null;

-- 3. Composite index for catalog counts & results per university + status
create index if not exists idx_applications_university_status
  on public.applications (university_id, status);

-- 4. Full-text GIN index for emails (Module 16 search_emails tool)
create index if not exists idx_emails_search_fts
  on public.emails using gin (
    to_tsvector(
      'simple',
      coalesce(subject, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(body_text, '') || ' ' || coalesce(sender, '')
    )
  );

-- 5. Partial index for open tasks by due date (reminders job)
create index if not exists idx_student_tasks_open_due_date
  on public.student_tasks (due_date asc)
  where done_at is null and due_date is not null;

-- 6. Partial index for unread notifications bell per user
create index if not exists idx_notifications_user_unread
  on public.notifications (user_id, created_at desc)
  where read_at is null;

-- 7. GIN index for university email_domains containment lookup
create index if not exists idx_universities_email_domains_gin
  on public.universities using gin (email_domains);

-- 8. Light helper RPC for search_emails (used by Module 16 read-only tool under caller RLS)
create or replace function public.search_emails_fts(
  p_query text,
  p_student_id uuid default null,
  p_limit integer default 15
)
returns table (
  id uuid,
  student_id uuid,
  sender text,
  subject text,
  summary text,
  category text,
  importance smallint,
  received_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id,
    e.student_id,
    e.sender,
    e.subject,
    e.summary,
    e.category,
    e.importance,
    e.received_at
  from public.emails e
  where e.is_restricted = false
    and (p_student_id is null or e.student_id = p_student_id)
    and to_tsvector(
          'simple',
          coalesce(e.subject, '') || ' ' || coalesce(e.summary, '') || ' ' || coalesce(e.body_text, '') || ' ' || coalesce(e.sender, '')
        ) @@ websearch_to_tsquery('simple', coalesce(p_query, ''))
  order by e.importance desc nulls last, e.received_at desc
  limit greatest(1, least(coalesce(p_limit, 15), 30));
$$;

revoke all on function public.search_emails_fts(text, uuid, integer) from public, anon;
grant execute on function public.search_emails_fts(text, uuid, integer) to authenticated;
