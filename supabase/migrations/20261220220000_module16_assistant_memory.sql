-- Module 16: Assistant memory (student_notes, chat_threads, chat_messages, reply_templates) + RLS

create table if not exists public.student_notes (
  student_id uuid primary key references public.students(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  last_built_at timestamptz,
  last_email_received_at timestamptz,
  build_attempts integer not null default 0,
  last_error text,
  updated_at timestamptz not null default now()
);

alter table public.student_notes enable row level security;

create policy student_notes_select_staff
  on public.student_notes for select to authenticated
  using ((select public.is_active_staff()));

create policy student_notes_insert_editor
  on public.student_notes for insert to authenticated
  with check ((select public.is_active_staff()) and public.can_edit_student(student_id));

create policy student_notes_update_editor
  on public.student_notes for update to authenticated
  using ((select public.is_active_staff()) and public.can_edit_student(student_id))
  with check ((select public.is_active_staff()) and public.can_edit_student(student_id));

-- Prevent clients from clearing edited_by_human on an existing human-edited item
create or replace function public.guard_student_notes_human_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_old_item jsonb;
  v_new_item jsonb;
begin
  if current_user = 'authenticated' and jsonb_typeof(old.items) = 'array' and jsonb_typeof(new.items) = 'array' then
    for v_old_item in select value from jsonb_array_elements(old.items) loop
      if coalesce((v_old_item->>'edited_by_human')::boolean, false) then
        select value into v_new_item
          from jsonb_array_elements(new.items)
         where value->>'id' = v_old_item->>'id'
         limit 1;
        if v_new_item is not null and not coalesce((v_new_item->>'edited_by_human')::boolean, false) then
          raise exception 'Cannot clear edited_by_human on a human-edited note item';
        end if;
      end if;
    end loop;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_student_notes_human_flag on public.student_notes;
create trigger trg_guard_student_notes_human_flag
  before update on public.student_notes
  for each row execute function public.guard_student_notes_human_flag();

-- Private chat threads & messages (owner only, even admin cannot read others)
create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chat_threads_user_updated
  on public.chat_threads (user_id, updated_at desc);

alter table public.chat_threads enable row level security;

create policy chat_threads_owner_all
  on public.chat_threads for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_active_staff()))
  with check (user_id = (select auth.uid()) and (select public.is_active_staff()));

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content text not null default '',
  tool_calls jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_thread_created
  on public.chat_messages (thread_id, created_at asc);

alter table public.chat_messages enable row level security;

create policy chat_messages_owner_all
  on public.chat_messages for all to authenticated
  using (
    (select public.is_active_staff())
    and exists (
      select 1 from public.chat_threads t
       where t.id = chat_messages.thread_id
         and t.user_id = (select auth.uid())
    )
  )
  with check (
    (select public.is_active_staff())
    and exists (
      select 1 from public.chat_threads t
       where t.id = chat_messages.thread_id
         and t.user_id = (select auth.uid())
    )
  );

-- Reply templates (staff read, admin manages)
create table if not exists public.reply_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  language text not null check (language in ('fr', 'en', 'ar', 'it', 'es', 'de', 'pt', 'ro')),
  category text not null default 'general',
  subject text not null default '',
  body text not null,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reply_templates_lang_cat
  on public.reply_templates (language, category, is_active);

create index if not exists idx_reply_templates_created_by
  on public.reply_templates (created_by);

alter table public.reply_templates enable row level security;

create policy reply_templates_select_staff
  on public.reply_templates for select to authenticated
  using ((select public.is_active_staff()));

create policy reply_templates_admin_write
  on public.reply_templates for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
