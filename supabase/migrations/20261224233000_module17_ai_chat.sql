-- Module 17: AI Chat schema hardening, compaction & pinned facts, owner-only RLS, app_settings defaults

-- 1. Extend chat_threads with student context, rolling compaction state, pinned facts & tab lock
alter table public.chat_threads
  add column if not exists student_id uuid references public.students(id) on delete set null,
  add column if not exists summary text,
  add column if not exists summary_until_message_id uuid references public.chat_messages(id) on delete set null,
  add column if not exists pinned jsonb not null default '[]'::jsonb,
  add column if not exists context_tokens integer not null default 0 check (context_tokens >= 0),
  add column if not exists last_compacted_at timestamptz,
  add column if not exists is_compacting boolean not null default false,
  add column if not exists compacting_started_at timestamptz;

create index if not exists idx_chat_threads_student_id
  on public.chat_threads (student_id)
  where student_id is not null;

create index if not exists idx_chat_threads_summary_until
  on public.chat_threads (summary_until_message_id)
  where summary_until_message_id is not null;

-- 2. Extend chat_messages with interruption flag, sources & structured card metadata
alter table public.chat_messages
  add column if not exists is_interrupted boolean not null default false,
  add column if not exists sources jsonb not null default '[]'::jsonb,
  add column if not exists card_data jsonb;

-- 3. Tighten RLS (B2):
-- chat_threads: strictly owner-private + active staff (even admins cannot read another user's chat)
drop policy if exists chat_threads_owner_all on public.chat_threads;
drop policy if exists chat_threads_owner_select on public.chat_threads;
drop policy if exists chat_threads_owner_insert on public.chat_threads;
drop policy if exists chat_threads_owner_update on public.chat_threads;
drop policy if exists chat_threads_owner_delete on public.chat_threads;

create policy chat_threads_owner_select
  on public.chat_threads for select to authenticated
  using ((select public.is_active_staff()) and user_id = (select auth.uid()));

create policy chat_threads_owner_insert
  on public.chat_threads for insert to authenticated
  with check ((select public.is_active_staff()) and user_id = (select auth.uid()));

create policy chat_threads_owner_update
  on public.chat_threads for update to authenticated
  using ((select public.is_active_staff()) and user_id = (select auth.uid()))
  with check ((select public.is_active_staff()) and user_id = (select auth.uid()));

create policy chat_threads_owner_delete
  on public.chat_threads for delete to authenticated
  using ((select public.is_active_staff()) and user_id = (select auth.uid()));

-- chat_messages: SELECT-only for thread owner (active staff). ALL inserts/updates/deletes are server-only
-- (service_role after session + ownership check), so browsers can NEVER forge roles, tool calls, or summaries.
drop policy if exists chat_messages_owner_all on public.chat_messages;
drop policy if exists chat_messages_owner_select on public.chat_messages;

create policy chat_messages_owner_select
  on public.chat_messages for select to authenticated
  using (
    (select public.is_active_staff())
    and exists (
      select 1 from public.chat_threads t
      where t.id = chat_messages.thread_id
        and t.user_id = (select auth.uid())
    )
  );

-- 4. Seed Module 17 chat cost/memory defaults WITHOUT overwriting existing admin choices (B12)
insert into public.app_settings (key, value)
values
  ('ai_chat_daily_limit_per_user', '60'::jsonb),
  ('ai_chat_max_answer_tokens', '800'::jsonb),
  ('ai_chat_max_draft_tokens', '1500'::jsonb),
  ('ai_chat_memory_limit_tokens', '30000'::jsonb)
on conflict (key) do nothing;
