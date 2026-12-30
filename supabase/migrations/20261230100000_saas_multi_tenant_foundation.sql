-- Phase B: Multi-tenant White-Label SaaS Foundation + Read-Only Super Admin
-- 1. public.agencies (tenant table + white-label branding & onboarding flag)
-- 2. public.super_admins (isolated from profiles and student_accounts via mutual-exclusion triggers)
-- 3. public.agency_hidden_catalog_items (per-agency hiding of shared global catalog rows)
-- 4. agency_id across tenant-owned tables (backfilled to GTS Agency #1) + nullable agency_id
--    on shared catalog tables (universities, university_programs, document_types) for
--    agency-private additions alongside the shared global catalog.
-- 5. Per-agency app_settings PK (agency_id, key), base_requirements, requirements, and
--    requirement_list_verifications so every director can freely customize their own
--    documents and catalog without affecting other agencies.
-- 6. Strict read-only RLS SELECT policies for super_admins (zero write policies!).
-- 7. agency-assets Storage bucket for agency logos & staff avatars (PNG/JPEG/WebP, max 2 MB).

-- ==========================================================================
-- 1. Agencies table & Agency #1 (GTS Going To Study)
-- ==========================================================================
create table if not exists public.agencies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  saas_name text not null default 'StudyFlow' check (char_length(btrim(saas_name)) between 1 and 80),
  logo_path text,
  primary_color text not null default '#1d4ed8' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  default_locale text not null default 'fr' check (default_locale in ('fr', 'en', 'ar')),
  is_active boolean not null default true,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_agencies_updated_at on public.agencies;
create trigger set_agencies_updated_at
  before update on public.agencies
  for each row execute function public.set_updated_at();

insert into public.agencies (id, slug, name, saas_name, primary_color, default_locale, is_active, onboarding_completed)
values (
  '00000000-0000-4000-8000-000000000001'::uuid,
  'gts',
  'GTS Going To Study',
  'GTS Management',
  '#1d4ed8',
  'fr',
  true,
  true
)
on conflict (id) do nothing;

alter table public.agencies enable row level security;
revoke all on table public.agencies from public, anon;
grant select, update on table public.agencies to authenticated;
grant select, insert, update, delete on table public.agencies to service_role;

-- ==========================================================================
-- 2. Super Admins table (completely separate from profiles & student_accounts)
-- ==========================================================================
create table if not exists public.super_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

alter table public.super_admins enable row level security;
revoke all on table public.super_admins from public, anon;
grant select on table public.super_admins to authenticated;
grant select, insert, update, delete on table public.super_admins to service_role;

-- ==========================================================================
-- 3. Add agency_id & avatar_path to profiles BEFORE defining tenant helpers
-- ==========================================================================
alter table public.profiles
  add column if not exists agency_id uuid references public.agencies(id) on delete restrict,
  add column if not exists avatar_path text;

update public.profiles
set agency_id = '00000000-0000-4000-8000-000000000001'::uuid
where agency_id is null;

alter table public.profiles
  alter column agency_id set not null,
  alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;

create index if not exists idx_profiles_agency_id on public.profiles (agency_id);

-- ==========================================================================
-- 4. Core tenant & role helper functions (SECURITY DEFINER, InitPlan-safe)
-- ==========================================================================
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.super_admins sa
    where sa.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;

create or replace function public.current_agency_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.agency_id
  from public.profiles p
  join public.agencies a on a.id = p.agency_id
  where p.id = (select auth.uid())
    and p.is_active = true
    and a.is_active = true
  limit 1;
$$;

revoke all on function public.current_agency_id() from public, anon;
grant execute on function public.current_agency_id() to authenticated, service_role;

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
    join public.agencies a on a.id = p.agency_id
    where p.id = (select auth.uid())
      and p.is_active = true
      and a.is_active = true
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
    join public.agencies a on a.id = p.agency_id
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role = 'admin'
      and a.is_active = true
  );
$$;

-- Mutual-exclusion triggers across super_admins, profiles, and student_accounts
create or replace function public.forbid_super_admin_if_other_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.profiles where id = new.user_id)
     or exists (select 1 from public.student_accounts where user_id = new.user_id) then
    raise exception 'User already belongs to an agency role and cannot be a super admin';
  end if;
  return new;
end;
$$;

revoke all on function public.forbid_super_admin_if_other_role() from public, anon, authenticated;
grant execute on function public.forbid_super_admin_if_other_role() to service_role;

drop trigger if exists trg_forbid_super_admin_if_other_role on public.super_admins;
create trigger trg_forbid_super_admin_if_other_role
  before insert or update of user_id on public.super_admins
  for each row execute function public.forbid_super_admin_if_other_role();

create or replace function public.forbid_staff_if_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.super_admins where user_id = new.id) then
    raise exception 'User is a super admin and cannot be an agency staff member';
  end if;
  return new;
end;
$$;

revoke all on function public.forbid_staff_if_super_admin() from public, anon, authenticated;
grant execute on function public.forbid_staff_if_super_admin() to service_role;

drop trigger if exists trg_forbid_staff_if_super_admin on public.profiles;
create trigger trg_forbid_staff_if_super_admin
  before insert or update of id on public.profiles
  for each row execute function public.forbid_staff_if_super_admin();

create or replace function public.forbid_student_if_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.super_admins where user_id = new.user_id) then
    raise exception 'User is a super admin and cannot be a student account';
  end if;
  return new;
end;
$$;

revoke all on function public.forbid_student_if_super_admin() from public, anon, authenticated;
grant execute on function public.forbid_student_if_super_admin() to service_role;

drop trigger if exists trg_forbid_student_if_super_admin on public.student_accounts;
create trigger trg_forbid_student_if_super_admin
  before insert or update of user_id on public.student_accounts
  for each row execute function public.forbid_student_if_super_admin();

-- Policies on super_admins and agencies
drop policy if exists super_admins_select_self on public.super_admins;
create policy super_admins_select_self
  on public.super_admins for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists agencies_select_staff_or_super on public.agencies;
create policy agencies_select_staff_or_super
  on public.agencies for select
  to authenticated
  using (
    id = (select public.current_agency_id())
    or (select public.is_super_admin())
  );

drop policy if exists agencies_update_own_admin on public.agencies;
create policy agencies_update_own_admin
  on public.agencies for update
  to authenticated
  using (
    (select public.is_admin())
    and id = (select public.current_agency_id())
  )
  with check (
    (select public.is_admin())
    and id = (select public.current_agency_id())
  );

-- ==========================================================================
-- 5. Per-agency hidden global catalog items
-- ==========================================================================
create table if not exists public.agency_hidden_catalog_items (
  agency_id uuid not null references public.agencies(id) on delete cascade,
  entity_type text not null check (entity_type in ('university', 'visa_type', 'scholarship', 'country', 'level', 'document_type')),
  entity_id uuid not null,
  hidden_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (agency_id, entity_type, entity_id)
);

create index if not exists idx_agency_hidden_catalog_agency on public.agency_hidden_catalog_items (agency_id);
create index if not exists idx_agency_hidden_catalog_hidden_by on public.agency_hidden_catalog_items (hidden_by);

alter table public.agency_hidden_catalog_items enable row level security;
revoke all on table public.agency_hidden_catalog_items from public, anon;
grant select, insert, delete on table public.agency_hidden_catalog_items to authenticated;
grant select, insert, update, delete on table public.agency_hidden_catalog_items to service_role;

drop policy if exists agency_hidden_select_own on public.agency_hidden_catalog_items;
create policy agency_hidden_select_own
  on public.agency_hidden_catalog_items for select
  to authenticated
  using (agency_id = (select public.current_agency_id()) or (select public.is_super_admin()));

drop policy if exists agency_hidden_insert_own_admin on public.agency_hidden_catalog_items;
create policy agency_hidden_insert_own_admin
  on public.agency_hidden_catalog_items for insert
  to authenticated
  with check ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

drop policy if exists agency_hidden_delete_own_admin on public.agency_hidden_catalog_items;
create policy agency_hidden_delete_own_admin
  on public.agency_hidden_catalog_items for delete
  to authenticated
  using ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

-- ==========================================================================
-- 6. Add agency_id to tenant tables & nullable agency_id to shared catalog
-- ==========================================================================
alter table public.students add column if not exists agency_id uuid references public.agencies(id) on delete restrict;
update public.students set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.students alter column agency_id set not null;
create index if not exists idx_students_agency_id on public.students (agency_id);

alter table public.student_accounts add column if not exists agency_id uuid references public.agencies(id) on delete restrict;
update public.student_accounts sa set agency_id = s.agency_id from public.students s where s.id = sa.student_id and sa.agency_id is null;
update public.student_accounts set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.student_accounts alter column agency_id set not null;
create index if not exists idx_student_accounts_agency_id on public.student_accounts (agency_id);

-- Shared catalog tables: NULL agency_id = global shared; non-null = agency-private
alter table public.document_types add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
create index if not exists idx_document_types_agency_id on public.document_types (agency_id);

alter table public.universities add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
create index if not exists idx_universities_agency_id on public.universities (agency_id);

alter table public.university_programs add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
create index if not exists idx_university_programs_agency_id on public.university_programs (agency_id);

-- Tenant-owned operational tables (using NOT NULL DEFAULT avoids triggering append-only guard on activity_log)
alter table public.activity_log
  add column if not exists agency_id uuid not null
  default '00000000-0000-4000-8000-000000000001'::uuid
  references public.agencies(id) on delete cascade;
create index if not exists idx_activity_log_agency_id on public.activity_log (agency_id);

alter table public.notifications add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.notifications set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.notifications alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
create index if not exists idx_notifications_agency_id on public.notifications (agency_id);

alter table public.ai_usage
  add column if not exists agency_id uuid not null
  default '00000000-0000-4000-8000-000000000001'::uuid
  references public.agencies(id) on delete cascade;
create index if not exists idx_ai_usage_agency_id on public.ai_usage (agency_id);

alter table public.emails add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.emails set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.emails alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
create index if not exists idx_emails_agency_id on public.emails (agency_id);

alter table public.sync_runs add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.sync_runs set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.sync_runs alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
create index if not exists idx_sync_runs_agency_id on public.sync_runs (agency_id);

alter table public.chat_threads add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.chat_threads set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.chat_threads alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
create index if not exists idx_chat_threads_agency_id on public.chat_threads (agency_id);

alter table public.reply_templates add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.reply_templates set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.reply_templates alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
create index if not exists idx_reply_templates_agency_id on public.reply_templates (agency_id);

alter table public.pdf_form_templates add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.pdf_form_templates set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.pdf_form_templates alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
create index if not exists idx_pdf_form_templates_agency_id on public.pdf_form_templates (agency_id);

-- Per-agency app_settings (composite PK: agency_id, key)
alter table public.app_settings add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.app_settings set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.app_settings alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
alter table public.app_settings drop constraint if exists app_settings_pkey;
alter table public.app_settings add constraint app_settings_pkey primary key (agency_id, key);
create index if not exists idx_app_settings_agency_id on public.app_settings (agency_id);

-- Per-agency base_requirements
alter table public.base_requirements add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.base_requirements set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.base_requirements alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
alter table public.base_requirements drop constraint if exists base_requirements_type_level_unique;
alter table public.base_requirements add constraint base_requirements_agency_type_level_unique unique nulls not distinct (agency_id, document_type_id, level_id);
create index if not exists idx_base_requirements_agency_id on public.base_requirements (agency_id);

-- Per-agency requirements
alter table public.requirements add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.requirements set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.requirements alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
alter table public.requirements drop constraint if exists requirements_country_id_level_id_document_type_id_key;
alter table public.requirements add constraint requirements_agency_country_level_doc_unique unique (agency_id, country_id, level_id, document_type_id);
create index if not exists idx_requirements_agency_id on public.requirements (agency_id);

-- Per-agency requirement_list_verifications
alter table public.requirement_list_verifications add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
update public.requirement_list_verifications set agency_id = '00000000-0000-4000-8000-000000000001'::uuid where agency_id is null;
alter table public.requirement_list_verifications alter column agency_id set not null, alter column agency_id set default '00000000-0000-4000-8000-000000000001'::uuid;
alter table public.requirement_list_verifications drop constraint if exists requirement_list_verifications_target_unique;
alter table public.requirement_list_verifications add constraint requirement_list_verifications_agency_target_unique unique nulls not distinct (agency_id, list_kind, country_id, level_id, visa_type_id, scholarship_id);
create index if not exists idx_rlv_agency_id on public.requirement_list_verifications (agency_id);

-- ==========================================================================
-- 7. Auto-fill agency_id safely on INSERT triggers
-- ==========================================================================
create or replace function public.autofill_student_agency_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.agency_id is null then
    new.agency_id := (select public.current_agency_id());
  end if;
  if new.agency_id is null and coalesce((select auth.role()), '') = 'service_role' then
    select p.agency_id into new.agency_id
    from public.profiles p
    where p.id = coalesce(new.created_by, new.assigned_to)
    limit 1;
    new.agency_id := coalesce(new.agency_id, '00000000-0000-4000-8000-000000000001'::uuid);
  end if;
  return new;
end;
$$;

revoke all on function public.autofill_student_agency_id() from public, anon, authenticated;
grant execute on function public.autofill_student_agency_id() to service_role;

drop trigger if exists trg_autofill_student_agency_id on public.students;
create trigger trg_autofill_student_agency_id
  before insert on public.students
  for each row execute function public.autofill_student_agency_id();

create or replace function public.autofill_student_account_agency_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select s.agency_id into new.agency_id
  from public.students s
  where s.id = new.student_id;
  return new;
end;
$$;

revoke all on function public.autofill_student_account_agency_id() from public, anon, authenticated;
grant execute on function public.autofill_student_account_agency_id() to service_role;

drop trigger if exists trg_autofill_student_account_agency_id on public.student_accounts;
create trigger trg_autofill_student_account_agency_id
  before insert or update of student_id on public.student_accounts
  for each row execute function public.autofill_student_account_agency_id();

-- ==========================================================================
-- 8. Per-agency guard_profile_update() (blocks cross-agency moves & super_admin edits)
-- ==========================================================================
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_other_admins integer;
  v_removing_active_admin boolean := false;
begin
  if tg_op = 'DELETE' then
    v_removing_active_admin := (old.role = 'admin' and old.is_active = true);
    if v_removing_active_admin then
      perform pg_advisory_xact_lock(hashtextextended('gts.profiles.active_admins_guard:' || old.agency_id::text, 0));
    end if;

    if v_uid is not null and old.id = v_uid then
      raise exception 'Cannot delete your own account';
    end if;

    if v_removing_active_admin then
      select count(*) into v_other_admins
      from public.profiles
      where agency_id = old.agency_id and role = 'admin' and is_active = true and id <> old.id;
      if v_other_admins = 0 then
        raise exception 'Cannot remove the last active administrator';
      end if;
    end if;
    return old;
  end if;

  if v_uid is not null and new.agency_id is distinct from old.agency_id then
    raise exception 'Cannot move a profile to another agency';
  end if;

  if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
    perform pg_advisory_xact_lock(hashtextextended('gts.profiles.active_admins_guard:' || old.agency_id::text, 0));
  end if;

  if v_uid is not null then
    if old.id = v_uid then
      if new.role is distinct from old.role then
        raise exception 'Cannot change your own role';
      end if;
      if new.is_active is distinct from old.is_active then
        raise exception 'Cannot disable or enable your own account';
      end if;
    end if;

    if not (select public.is_admin()) then
      if new.role is distinct from old.role then
        raise exception 'Only admins can change profile role';
      end if;
      if new.is_active is distinct from old.is_active then
        raise exception 'Only admins can change profile active state';
      end if;
      if new.must_change_password is distinct from old.must_change_password
         and coalesce(current_setting('app.internal_password_change', true), '') <> 'on' then
        raise exception 'Use complete_password_change() to clear must_change_password';
      end if;
    end if;
  end if;

  v_removing_active_admin := (
    old.role = 'admin'
    and old.is_active = true
    and (new.role <> 'admin' or new.is_active = false)
  );
  if v_removing_active_admin then
    select count(*) into v_other_admins
    from public.profiles
    where agency_id = old.agency_id and role = 'admin' and is_active = true and id <> old.id;
    if v_other_admins = 0 then
      raise exception 'Cannot remove the last active administrator';
    end if;
  end if;

  return new;
end;
$$;

-- ==========================================================================
-- 9. Tenant-scoped can_edit_student() + RLS policies (incl. read-only super_admin)
-- ==========================================================================
create or replace function public.can_edit_student(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students s
    where s.id = target_student_id
      and s.agency_id = (select public.current_agency_id())
      and (
        (select public.is_admin())
        or (
          (select public.is_active_staff())
          and s.assigned_to = (select auth.uid())
          and s.status <> 'archived'
        )
      )
  );
$$;

-- Profiles: same agency read/manage OR super_admin read-only
drop policy if exists profiles_select_active_staff on public.profiles;
drop policy if exists profiles_select_self on public.profiles;
drop policy if exists profiles_select_admin on public.profiles;
create policy profiles_select_tenant_or_super
  on public.profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or agency_id = (select public.current_agency_id())
    or (select public.is_super_admin())
  );

drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_own_agency_admin
  on public.profiles for update
  to authenticated
  using ((select public.is_admin()) and agency_id = (select public.current_agency_id()))
  with check ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

-- Students: same agency OR super_admin read-only (zero super_admin writes)
drop policy if exists students_select_active_staff on public.students;
create policy students_select_tenant_or_super
  on public.students for select
  to authenticated
  using (
    agency_id = (select public.current_agency_id())
    or (select public.is_super_admin())
  );

drop policy if exists students_insert_active_staff on public.students;
create policy students_insert_own_agency_staff
  on public.students for insert
  to authenticated
  with check (
    (select public.is_active_staff())
    and agency_id = (select public.current_agency_id())
  );

drop policy if exists students_update_authorized on public.students;
create policy students_update_own_agency_authorized
  on public.students for update
  to authenticated
  using (agency_id = (select public.current_agency_id()) and public.can_edit_student(id))
  with check (agency_id = (select public.current_agency_id()) and public.can_edit_student(id));

drop policy if exists students_delete_admin on public.students;
create policy students_delete_own_agency_admin
  on public.students for delete
  to authenticated
  using ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

-- Tenant-scoped policies on app_settings, base_requirements, requirements, requirement_list_verifications
drop policy if exists app_settings_select_active_staff on public.app_settings;
drop policy if exists app_settings_manage_admin on public.app_settings;
create policy app_settings_select_own_agency
  on public.app_settings for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));
create policy app_settings_manage_own_agency_admin
  on public.app_settings for all
  to authenticated
  using ((select public.is_admin()) and agency_id = (select public.current_agency_id()))
  with check ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

drop policy if exists base_requirements_select_active_staff on public.base_requirements;
drop policy if exists base_requirements_manage_admin on public.base_requirements;
create policy base_requirements_select_own_agency
  on public.base_requirements for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));
create policy base_requirements_manage_own_agency_admin
  on public.base_requirements for all
  to authenticated
  using ((select public.is_admin()) and agency_id = (select public.current_agency_id()))
  with check ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

drop policy if exists requirements_select_active_staff on public.requirements;
drop policy if exists requirements_manage_admin on public.requirements;
create policy requirements_select_own_agency
  on public.requirements for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));
create policy requirements_manage_own_agency_admin
  on public.requirements for all
  to authenticated
  using ((select public.is_admin()) and agency_id = (select public.current_agency_id()))
  with check ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

drop policy if exists rlv_select_active_staff on public.requirement_list_verifications;
drop policy if exists rlv_manage_admin on public.requirement_list_verifications;
create policy rlv_select_own_agency
  on public.requirement_list_verifications for select
  to authenticated
  using (agency_id = (select public.current_agency_id()));
create policy rlv_manage_own_agency_admin
  on public.requirement_list_verifications for all
  to authenticated
  using ((select public.is_admin()) and agency_id = (select public.current_agency_id()))
  with check ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

-- Shared catalog tables: read global (agency_id is null) OR own agency; admin writes own agency rows (GTS keeps editing global)
drop policy if exists document_types_select_active_staff on public.document_types;
drop policy if exists document_types_manage_admin on public.document_types;
create policy document_types_select_scoped
  on public.document_types for select
  to authenticated
  using (
    (agency_id is null and (select public.is_active_staff()))
    or agency_id = (select public.current_agency_id())
  );
create policy document_types_manage_scoped_admin
  on public.document_types for all
  to authenticated
  using ((select public.is_admin()) and (agency_id = (select public.current_agency_id())))
  with check ((select public.is_admin()) and (agency_id = (select public.current_agency_id())));

drop policy if exists universities_select_staff on public.universities;
drop policy if exists universities_select_active_staff on public.universities;
drop policy if exists universities_insert_staff on public.universities;
drop policy if exists universities_update_admin on public.universities;
drop policy if exists universities_delete_admin on public.universities;
create policy universities_select_scoped
  on public.universities for select
  to authenticated
  using (
    (agency_id is null and (select public.is_active_staff()))
    or agency_id = (select public.current_agency_id())
    or (select public.is_super_admin())
  );
create policy universities_insert_own_agency
  on public.universities for insert
  to authenticated
  with check (
    (select public.is_active_staff())
    and (agency_id is null or agency_id = (select public.current_agency_id()))
  );
create policy universities_update_own_agency_admin
  on public.universities for update
  to authenticated
  using ((select public.is_admin()) and (agency_id is null or agency_id = (select public.current_agency_id())))
  with check ((select public.is_admin()) and (agency_id is null or agency_id = (select public.current_agency_id())));
create policy universities_delete_own_agency_admin
  on public.universities for delete
  to authenticated
  using ((select public.is_admin()) and agency_id = (select public.current_agency_id()));

-- Strict tenant isolation on student-child & operational tables (+ super_admin READ-ONLY on selected tables)
drop policy if exists applications_select_staff on public.applications;
create policy applications_select_tenant_or_super
  on public.applications for select
  to authenticated
  using (
    exists (
      select 1 from public.students s
      where s.id = applications.student_id
        and (s.agency_id = (select public.current_agency_id()) or (select public.is_super_admin()))
    )
  );

drop policy if exists application_fees_select_staff on public.application_fees;
create policy application_fees_select_tenant_or_super
  on public.application_fees for select
  to authenticated
  using (
    exists (
      select 1 from public.students s
      where s.id = application_fees.student_id
        and (s.agency_id = (select public.current_agency_id()) or (select public.is_super_admin()))
    )
  );

drop policy if exists student_payments_select_staff on public.student_payments;
create policy student_payments_select_tenant_or_super
  on public.student_payments for select
  to authenticated
  using (
    exists (
      select 1 from public.students s
      where s.id = student_payments.student_id
        and (s.agency_id = (select public.current_agency_id()) or (select public.is_super_admin()))
    )
  );

drop policy if exists student_files_select_active_staff on public.student_files;
create policy student_files_select_tenant_or_super
  on public.student_files for select
  to authenticated
  using (
    exists (
      select 1 from public.students s
      where s.id = student_files.student_id
        and (s.agency_id = (select public.current_agency_id()) or (select public.is_super_admin()))
    )
  );

drop policy if exists activity_log_select_admin on public.activity_log;
drop policy if exists activity_log_select_staff on public.activity_log;
create policy activity_log_select_own_agency_or_super
  on public.activity_log for select
  to authenticated
  using (
    ((select public.is_admin()) and agency_id = (select public.current_agency_id()))
    or (select public.is_super_admin())
  );

-- Explicit tenant scoping on student_documents & document_files
drop policy if exists student_documents_select_active_staff on public.student_documents;
create policy student_documents_select_own_agency
  on public.student_documents for select
  to authenticated
  using (
    exists (
      select 1 from public.students s
      where s.id = student_documents.student_id
        and s.agency_id = (select public.current_agency_id())
    )
  );

drop policy if exists document_files_select_active_staff on public.document_files;
create policy document_files_select_own_agency
  on public.document_files for select
  to authenticated
  using (
    exists (
      select 1 from public.students s
      where s.id = document_files.student_id
        and s.agency_id = (select public.current_agency_id())
    )
  );

-- ==========================================================================
-- 10. Scoped portal helpers & effective_requirements()
-- ==========================================================================
create or replace function public._portal_agency_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select sa.agency_id
  from public.student_accounts sa
  where sa.user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function public._portal_agency_id() from public, anon, authenticated;
grant execute on function public._portal_agency_id() to service_role;

create or replace function public._portal_bool_setting(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when jsonb_typeof(value) = 'boolean' then value::boolean
      when jsonb_typeof(value) = 'string' then lower(btrim(value #>> '{}')) = 'true'
      else false
    end
    from public.app_settings
    where key = p_key
      and agency_id = coalesce(
        public._portal_agency_id(),
        (select public.current_agency_id()),
        '00000000-0000-4000-8000-000000000001'::uuid
      )
    limit 1
  ), false);
$$;

create or replace function public._portal_text_setting(p_key text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when jsonb_typeof(value) = 'string' then btrim(value #>> '{}')
      else ''
    end
    from public.app_settings
    where key = p_key
      and agency_id = coalesce(
        public._portal_agency_id(),
        (select public.current_agency_id()),
        '00000000-0000-4000-8000-000000000001'::uuid
      )
    limit 1
  ), '');
$$;

drop function if exists public.effective_requirements(uuid, uuid);
create or replace function public.effective_requirements(
  p_country_id uuid,
  p_level_id uuid,
  p_agency_id uuid default null
)
returns table (
  document_type_id uuid,
  document_code text,
  name_fr text,
  name_en text,
  name_ar text,
  needs_translation boolean,
  note text,
  origin text,
  sort_order integer,
  one_per_year boolean,
  is_sensitive boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with ctx as (
    select
      coalesce(p_agency_id, (select public.current_agency_id()), '00000000-0000-4000-8000-000000000001'::uuid) as aid,
      (
        (select public.is_active_staff())
        or coalesce((select auth.role()), '') = 'service_role'
        or coalesce(current_setting('app.internal_effective_req', true), '') = 'on'
        or (
          session_user in ('postgres', 'supabase_admin')
          and coalesce(current_setting('role', true), '') in ('', 'none', 'postgres', 'supabase_admin', 'service_role')
        )
      ) as allowed
  ),
  base_global as (
    select br.document_type_id, br.needs_translation, br.note, br.sort_order
    from public.base_requirements br, ctx
    where br.agency_id = ctx.aid and br.level_id is null
  ),
  base_level as (
    select br.document_type_id, br.needs_translation, br.note, br.sort_order
    from public.base_requirements br, ctx
    where br.agency_id = ctx.aid and p_level_id is not null and br.level_id = p_level_id
  ),
  country_level as (
    select r.document_type_id, r.needs_translation, r.note, r.sort_order
    from public.requirements r, ctx
    where r.agency_id = ctx.aid
      and p_country_id is not null
      and p_level_id is not null
      and r.country_id = p_country_id
      and r.level_id = p_level_id
  ),
  all_type_ids as (
    select document_type_id from base_global
    union
    select document_type_id from base_level
    union
    select document_type_id from country_level
  )
  select
    dt.id as document_type_id,
    dt.code as document_code,
    dt.name_fr,
    dt.name_en,
    dt.name_ar,
    coalesce(cl.needs_translation, bl.needs_translation, bg.needs_translation, false) as needs_translation,
    coalesce(nullif(btrim(cl.note), ''), nullif(btrim(bl.note), ''), nullif(btrim(bg.note), '')) as note,
    case when bg.document_type_id is not null or bl.document_type_id is not null then 'base' else 'country_level' end as origin,
    coalesce(bg.sort_order, bl.sort_order, 100 + coalesce(cl.sort_order, 0), 100 + dt.sort_order) as sort_order,
    dt.one_per_year,
    dt.is_sensitive
  from all_type_ids ids
  join public.document_types dt on dt.id = ids.document_type_id
  left join base_global bg on bg.document_type_id = dt.id
  left join base_level bl on bl.document_type_id = dt.id
  left join country_level cl on cl.document_type_id = dt.id
  cross join ctx
  where ctx.allowed
    and dt.is_active = true
    and (dt.agency_id is null or dt.agency_id = ctx.aid)
    and not exists (
      select 1 from public.agency_hidden_catalog_items h
      where h.agency_id = ctx.aid
        and h.entity_type = 'document_type'
        and h.entity_id = dt.id
    )
  order by
    case when bg.document_type_id is not null or bl.document_type_id is not null then 0 else 1 end,
    coalesce(bg.sort_order, bl.sort_order, cl.sort_order, dt.sort_order),
    dt.sort_order,
    dt.name_en;
$$;

revoke all on function public.effective_requirements(uuid, uuid, uuid) from public, anon;
grant execute on function public.effective_requirements(uuid, uuid, uuid) to authenticated, service_role;

-- Scoped save_base_requirements & save_country_level_requirements
create or replace function public.save_base_requirements(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency_id uuid := (select public.current_agency_id());
  v_added integer := 0;
  v_updated integer := 0;
  v_removed integer := 0;
  v_open_students integer := 0;
begin
  if not (select public.is_admin()) or v_agency_id is null then
    raise exception 'Forbidden';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'p_items must be a JSON array';
  end if;

  select count(*) into v_open_students
  from public.students s
  join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
  where s.agency_id = v_agency_id and s.status = 'open' and sf.status = 'open';

  with desired as (
    select
      (item ->> 'document_type_id')::uuid as document_type_id,
      nullif(btrim(coalesce(item ->> 'level_id', '')), '')::uuid as level_id,
      coalesce((item ->> 'needs_translation')::boolean, false) as needs_translation,
      nullif(btrim(coalesce(item ->> 'note', '')), '') as note,
      coalesce((item ->> 'sort_order')::integer, 0) as sort_order
    from jsonb_array_elements(p_items) as item
  ),
  del as (
    delete from public.base_requirements br
    where br.agency_id = v_agency_id
      and not exists (
        select 1 from desired d
        where d.document_type_id = br.document_type_id
          and d.level_id is not distinct from br.level_id
      )
    returning br.id
  ),
  upd as (
    update public.base_requirements br
    set needs_translation = d.needs_translation, note = d.note, sort_order = d.sort_order, updated_at = now()
    from desired d
    where br.agency_id = v_agency_id
      and br.document_type_id = d.document_type_id
      and br.level_id is not distinct from d.level_id
      and (br.needs_translation is distinct from d.needs_translation or br.note is distinct from d.note or br.sort_order is distinct from d.sort_order)
    returning br.id
  ),
  ins as (
    insert into public.base_requirements (agency_id, document_type_id, level_id, needs_translation, note, sort_order)
    select v_agency_id, d.document_type_id, d.level_id, d.needs_translation, d.note, d.sort_order
    from desired d
    where not exists (
      select 1 from public.base_requirements br
      where br.agency_id = v_agency_id and br.document_type_id = d.document_type_id and br.level_id is not distinct from d.level_id
    )
    returning id
  )
  select (select count(*) from ins), (select count(*) from upd), (select count(*) from del)
  into v_added, v_updated, v_removed;

  insert into public.requirement_list_verifications (agency_id, list_kind, edited_by_human)
  values (v_agency_id, 'base', true)
  on conflict (agency_id, list_kind, country_id, level_id, visa_type_id, scholarship_id)
  do update set edited_by_human = true, updated_at = now();

  return jsonb_build_object('added', v_added, 'updated', v_updated, 'removed', v_removed, 'affected_open_students', v_open_students);
end;
$$;

revoke all on function public.save_base_requirements(jsonb) from public, anon;
grant execute on function public.save_base_requirements(jsonb) to authenticated, service_role;

create or replace function public.save_country_level_requirements(
  p_country_id uuid,
  p_level_id uuid,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency_id uuid := (select public.current_agency_id());
  v_open_students integer := 0;
  v_added integer := 0;
  v_updated integer := 0;
  v_removed integer := 0;
begin
  if not (select public.is_admin()) or v_agency_id is null then
    raise exception 'Forbidden';
  end if;
  if not exists (select 1 from public.countries where id = p_country_id) then raise exception 'Invalid country_id'; end if;
  if not exists (select 1 from public.levels where id = p_level_id) then raise exception 'Invalid level_id'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'p_items must be a JSON array'; end if;

  select count(*) into v_open_students
  from public.students s
  join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
  where s.agency_id = v_agency_id and s.country_id = p_country_id and s.level_id = p_level_id and s.status = 'open' and sf.status = 'open';

  with desired as (
    select
      (item ->> 'document_type_id')::uuid as document_type_id,
      coalesce((item ->> 'needs_translation')::boolean, false) as needs_translation,
      nullif(btrim(coalesce(item ->> 'note', '')), '') as note,
      coalesce((item ->> 'sort_order')::integer, 0) as sort_order
    from jsonb_array_elements(p_items) as item
  ),
  deleted as (
    delete from public.requirements r
    where r.agency_id = v_agency_id and r.country_id = p_country_id and r.level_id = p_level_id
      and not exists (select 1 from desired d where d.document_type_id = r.document_type_id)
    returning r.id
  ),
  updated_rows as (
    update public.requirements r
    set needs_translation = d.needs_translation, note = d.note, sort_order = d.sort_order, updated_at = now()
    from desired d
    where r.agency_id = v_agency_id and r.country_id = p_country_id and r.level_id = p_level_id
      and r.document_type_id = d.document_type_id
      and (r.needs_translation is distinct from d.needs_translation or r.note is distinct from d.note or r.sort_order is distinct from d.sort_order)
    returning r.id
  ),
  inserted as (
    insert into public.requirements (agency_id, country_id, level_id, document_type_id, needs_translation, note, sort_order)
    select v_agency_id, p_country_id, p_level_id, d.document_type_id, d.needs_translation, d.note, d.sort_order
    from desired d
    where not exists (
      select 1 from public.requirements r
      where r.agency_id = v_agency_id and r.country_id = p_country_id and r.level_id = p_level_id and r.document_type_id = d.document_type_id
    )
    returning id
  )
  select (select count(*) from inserted), (select count(*) from updated_rows), (select count(*) from deleted)
  into v_added, v_updated, v_removed;

  insert into public.requirement_list_verifications (agency_id, list_kind, country_id, level_id, edited_by_human)
  values (v_agency_id, 'country_level', p_country_id, p_level_id, true)
  on conflict (agency_id, list_kind, country_id, level_id, visa_type_id, scholarship_id)
  do update set edited_by_human = true, updated_at = now();

  return jsonb_build_object('added', v_added, 'updated', v_updated, 'removed', v_removed, 'affected_open_students', v_open_students);
end;
$$;

revoke all on function public.save_country_level_requirements(uuid, uuid, jsonb) from public, anon;
grant execute on function public.save_country_level_requirements(uuid, uuid, jsonb) to authenticated, service_role;

-- Update sync triggers to scope strictly by agency_id
create or replace function public.sync_open_files_on_base_requirement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency_id uuid := coalesce(new.agency_id, old.agency_id);
  v_level_id uuid := coalesce(new.level_id, old.level_id);
  rec record;
begin
  for rec in
    select sf.id as file_id, s.id as student_id, s.country_id, s.level_id
    from public.students s
    join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
    where s.agency_id = v_agency_id and s.status = 'open' and sf.status = 'open'
      and (v_level_id is null or s.level_id = v_level_id)
  loop
    perform public.sync_application_file_to_effective(rec.file_id, rec.student_id, rec.country_id, rec.level_id);
  end loop;
  return coalesce(new, old);
end;
$$;

create or replace function public.sync_open_files_on_requirement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency_id uuid := coalesce(new.agency_id, old.agency_id);
  v_country_id uuid := coalesce(new.country_id, old.country_id);
  v_level_id uuid := coalesce(new.level_id, old.level_id);
  rec record;
begin
  for rec in
    select sf.id as file_id, s.id as student_id
    from public.students s
    join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
    where s.agency_id = v_agency_id and s.country_id = v_country_id and s.level_id = v_level_id
      and s.status = 'open' and sf.status = 'open'
  loop
    perform public.sync_application_file_to_effective(rec.file_id, rec.student_id, v_country_id, v_level_id);
  end loop;
  return coalesce(new, old);
end;
$$;

-- ==========================================================================
-- 11. Provisioning RPC for new agencies (service_role ONLY)
-- ==========================================================================
create or replace function public.provision_new_agency_defaults(p_agency_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_template_id uuid := '00000000-0000-4000-8000-000000000001'::uuid;
begin
  if not exists (select 1 from public.agencies where id = p_agency_id) then
    raise exception 'Agency not found';
  end if;

  insert into public.app_settings (agency_id, key, value)
  values
    (p_agency_id, 'summary_language', '"fr"'::jsonb),
    (p_agency_id, 'passport_expiry_warning_months', '6'::jsonb),
    (p_agency_id, 'email_retention_months', '12'::jsonb),
    (p_agency_id, 'email_sync_start_days', '30'::jsonb),
    (p_agency_id, 'ai_daily_limit_per_user', '50'::jsonb),
    (p_agency_id, 'ai_monthly_budget_usd', '10'::jsonb),
    (p_agency_id, 'ai_chat_daily_limit_per_user', '60'::jsonb),
    (p_agency_id, 'ai_chat_max_answer_tokens', '800'::jsonb),
    (p_agency_id, 'ai_chat_max_draft_tokens', '1500'::jsonb),
    (p_agency_id, 'ai_chat_memory_limit_tokens', '30000'::jsonb),
    (p_agency_id, 'catalog_website_check_enabled', 'false'::jsonb),
    (p_agency_id, 'student_portal_enabled', 'false'::jsonb),
    (p_agency_id, 'student_portal_allow_files', 'false'::jsonb),
    (p_agency_id, 'student_portal_allow_payments', 'false'::jsonb),
    (p_agency_id, 'student_portal_contact_text', '""'::jsonb)
  on conflict (agency_id, key) do nothing;

  insert into public.base_requirements (agency_id, document_type_id, level_id, needs_translation, note, sort_order)
  select p_agency_id, br.document_type_id, br.level_id, br.needs_translation, br.note, br.sort_order
  from public.base_requirements br
  where br.agency_id = v_template_id
  on conflict (agency_id, document_type_id, level_id) do nothing;

  insert into public.requirements (agency_id, country_id, level_id, document_type_id, needs_translation, note, sort_order)
  select p_agency_id, r.country_id, r.level_id, r.document_type_id, r.needs_translation, r.note, r.sort_order
  from public.requirements r
  where r.agency_id = v_template_id
  on conflict (agency_id, country_id, level_id, document_type_id) do nothing;

  insert into public.requirement_list_verifications (agency_id, list_kind, verified_at, verified_by, edited_by_human)
  values (p_agency_id, 'base', null, null, false)
  on conflict (agency_id, list_kind, country_id, level_id, visa_type_id, scholarship_id) do nothing;
end;
$$;

revoke all on function public.provision_new_agency_defaults(uuid) from public, anon, authenticated;
grant execute on function public.provision_new_agency_defaults(uuid) to service_role;

-- Toggle hidden global catalog item per agency (admin only)
create or replace function public.toggle_agency_hidden_catalog_item(
  p_entity_type text,
  p_entity_id uuid,
  p_hidden boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency_id uuid := (select public.current_agency_id());
begin
  if not (select public.is_admin()) or v_agency_id is null then
    raise exception 'Forbidden';
  end if;
  if p_hidden then
    insert into public.agency_hidden_catalog_items (agency_id, entity_type, entity_id, hidden_by)
    values (v_agency_id, p_entity_type, p_entity_id, (select auth.uid()))
    on conflict (agency_id, entity_type, entity_id) do nothing;
  else
    delete from public.agency_hidden_catalog_items
    where agency_id = v_agency_id and entity_type = p_entity_type and entity_id = p_entity_id;
  end if;
end;
$$;

revoke all on function public.toggle_agency_hidden_catalog_item(text, uuid, boolean) from public, anon;
grant execute on function public.toggle_agency_hidden_catalog_item(text, uuid, boolean) to authenticated, service_role;

-- ==========================================================================
-- 12. agency-assets Storage bucket (logos & staff avatars, PNG/JPEG/WebP, 2 MB)
-- ==========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agency-assets', 'agency-assets', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists agency_assets_select_scoped on storage.objects;
create policy agency_assets_select_scoped
  on storage.objects for select to authenticated
  using (
    bucket_id = 'agency-assets'
    and (
      split_part(name, '/', 1) = (select public.current_agency_id())::text
      or (select public.is_super_admin())
    )
  );

drop policy if exists agency_assets_write_own_admin on storage.objects;
create policy agency_assets_write_own_admin
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'agency-assets'
    and (select public.is_admin())
    and split_part(name, '/', 1) = (select public.current_agency_id())::text
  );

drop policy if exists agency_assets_update_own_admin on storage.objects;
create policy agency_assets_update_own_admin
  on storage.objects for update to authenticated
  using (
    bucket_id = 'agency-assets'
    and (select public.is_admin())
    and split_part(name, '/', 1) = (select public.current_agency_id())::text
  )
  with check (
    bucket_id = 'agency-assets'
    and (select public.is_admin())
    and split_part(name, '/', 1) = (select public.current_agency_id())::text
  );

drop policy if exists agency_assets_delete_own_admin on storage.objects;
create policy agency_assets_delete_own_admin
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'agency-assets'
    and (select public.is_admin())
    and split_part(name, '/', 1) = (select public.current_agency_id())::text
  );
