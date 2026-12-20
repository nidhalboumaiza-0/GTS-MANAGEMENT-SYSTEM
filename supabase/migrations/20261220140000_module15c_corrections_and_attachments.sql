-- Module 15C:
-- 1. email_ai_corrections table for few-shot examples (sanitized, capped at 5)
-- 2. emails.ai_attachment_meta jsonb to log read/skipped attachment metadata (never content)

create table if not exists public.email_ai_corrections (
  id uuid primary key default gen_random_uuid(),
  email_id uuid not null references public.emails(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  university_id uuid references public.universities(id) on delete set null,
  original_type text,
  original_proposals jsonb not null default '[]'::jsonb,
  corrected_type text,
  corrected_proposals jsonb not null default '[]'::jsonb,
  action text not null check (action in ('accepted_edited', 'dismissed')),
  reason text,
  summary_snapshot text,
  corrected_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_ai_corrections_email_id
  on public.email_ai_corrections (email_id);
create index if not exists idx_email_ai_corrections_student_id
  on public.email_ai_corrections (student_id);
create index if not exists idx_email_ai_corrections_university_id
  on public.email_ai_corrections (university_id);
create index if not exists idx_email_ai_corrections_corrected_by
  on public.email_ai_corrections (corrected_by);
create index if not exists idx_email_ai_corrections_type_created
  on public.email_ai_corrections (original_type, created_at desc);

alter table public.email_ai_corrections enable row level security;

drop policy if exists "email_ai_corrections_select_staff" on public.email_ai_corrections;
create policy "email_ai_corrections_select_staff"
  on public.email_ai_corrections
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_active_staff())
      and exists (
        select 1 from public.students s
        where s.id = email_ai_corrections.student_id
          and s.assigned_to = (select auth.uid())
      )
    )
  );

-- Note: writes are performed strictly by server-side service_role code (no insert/update/delete policies for authenticated).

alter table public.emails
  add column if not exists ai_attachment_meta jsonb not null default '{}'::jsonb;
