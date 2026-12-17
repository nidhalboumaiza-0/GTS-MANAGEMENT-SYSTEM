-- Security definer helpers (non-recursive RLS checks)
create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role = 'admin'
  );
$$;

create or replace function public.can_edit_student(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.students s on s.id = target_student_id
    where p.id = (select auth.uid())
      and p.is_active = true
      and (
        p.role = 'admin'
        or (s.assigned_to = p.id and s.status <> 'archived')
      )
  );
$$;

-- Enable Row Level Security on every Phase 1 table
alter table public.profiles enable row level security;
alter table public.countries enable row level security;
alter table public.levels enable row level security;
alter table public.document_types enable row level security;
alter table public.requirements enable row level security;
alter table public.app_settings enable row level security;
alter table public.students enable row level security;
alter table public.student_documents enable row level security;
alter table public.document_files enable row level security;
alter table public.activity_log enable row level security;

-- profiles
create policy profiles_select_active_staff
  on public.profiles for select
  to authenticated
  using (public.is_active_staff());

create policy profiles_insert_admin
  on public.profiles for insert
  to authenticated
  with check (public.is_admin());

create policy profiles_update_admin_or_self
  on public.profiles for update
  to authenticated
  using (
    public.is_admin()
    or (id = (select auth.uid()) and public.is_active_staff())
  )
  with check (
    public.is_admin()
    or (id = (select auth.uid()) and public.is_active_staff())
  );

create policy profiles_delete_admin
  on public.profiles for delete
  to authenticated
  using (public.is_admin());

-- countries
create policy countries_select_active_staff
  on public.countries for select
  to authenticated
  using (public.is_active_staff());

create policy countries_insert_admin
  on public.countries for insert
  to authenticated
  with check (public.is_admin());

create policy countries_update_admin
  on public.countries for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy countries_delete_admin
  on public.countries for delete
  to authenticated
  using (public.is_admin());

-- levels
create policy levels_select_active_staff
  on public.levels for select
  to authenticated
  using (public.is_active_staff());

create policy levels_insert_admin
  on public.levels for insert
  to authenticated
  with check (public.is_admin());

create policy levels_update_admin
  on public.levels for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy levels_delete_admin
  on public.levels for delete
  to authenticated
  using (public.is_admin());

-- document_types
create policy document_types_select_active_staff
  on public.document_types for select
  to authenticated
  using (public.is_active_staff());

create policy document_types_insert_admin
  on public.document_types for insert
  to authenticated
  with check (public.is_admin());

create policy document_types_update_admin
  on public.document_types for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy document_types_delete_admin
  on public.document_types for delete
  to authenticated
  using (public.is_admin());

-- requirements
create policy requirements_select_active_staff
  on public.requirements for select
  to authenticated
  using (public.is_active_staff());

create policy requirements_insert_admin
  on public.requirements for insert
  to authenticated
  with check (public.is_admin());

create policy requirements_update_admin
  on public.requirements for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy requirements_delete_admin
  on public.requirements for delete
  to authenticated
  using (public.is_admin());

-- app_settings
create policy app_settings_select_active_staff
  on public.app_settings for select
  to authenticated
  using (public.is_active_staff());

create policy app_settings_insert_admin
  on public.app_settings for insert
  to authenticated
  with check (public.is_admin());

create policy app_settings_update_admin
  on public.app_settings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy app_settings_delete_admin
  on public.app_settings for delete
  to authenticated
  using (public.is_admin());

-- students
create policy students_select_active_staff
  on public.students for select
  to authenticated
  using (public.is_active_staff());

create policy students_insert_staff
  on public.students for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      public.is_active_staff()
      and created_by = (select auth.uid())
      and assigned_to = (select auth.uid())
      and status = 'open'
    )
  );

create policy students_update_authorized
  on public.students for update
  to authenticated
  using (public.can_edit_student(id))
  with check (public.can_edit_student(id));

create policy students_delete_admin
  on public.students for delete
  to authenticated
  using (public.is_admin());

-- student_documents
create policy student_documents_select_active_staff
  on public.student_documents for select
  to authenticated
  using (public.is_active_staff());

create policy student_documents_insert_authorized
  on public.student_documents for insert
  to authenticated
  with check (public.can_edit_student(student_id));

create policy student_documents_update_authorized
  on public.student_documents for update
  to authenticated
  using (public.can_edit_student(student_id))
  with check (public.can_edit_student(student_id));

create policy student_documents_delete_admin
  on public.student_documents for delete
  to authenticated
  using (public.is_admin());

-- document_files
create policy document_files_select_active_staff
  on public.document_files for select
  to authenticated
  using (public.is_active_staff());

create policy document_files_insert_authorized
  on public.document_files for insert
  to authenticated
  with check (
    public.can_edit_student(student_id)
    and (
      public.is_admin()
      or uploaded_by = (select auth.uid())
    )
  );

create policy document_files_update_authorized
  on public.document_files for update
  to authenticated
  using (public.can_edit_student(student_id))
  with check (public.can_edit_student(student_id));

create policy document_files_delete_authorized
  on public.document_files for delete
  to authenticated
  using (public.can_edit_student(student_id));

-- activity_log (admin only read per A2; append-only)
create policy activity_log_select_admin
  on public.activity_log for select
  to authenticated
  using (public.is_admin());

create policy activity_log_insert_active_staff
  on public.activity_log for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      public.is_active_staff()
      and actor_id = (select auth.uid())
    )
  );
