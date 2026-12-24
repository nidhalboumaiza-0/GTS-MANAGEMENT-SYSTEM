-- Module 16C: Student identity data, PDF form templates library, saved filled forms, Storage policies, audit allow-list

-- 1. Student identity (optional fields, 1:1 with students; passport_number/expiry stay on students)
create table if not exists public.student_identity (
  student_id uuid primary key references public.students(id) on delete cascade,
  birth_date date,
  birth_place text,
  birth_country text,
  nationality text,
  sex text check (sex is null or sex in ('M', 'F', 'X')),
  marital_status text check (marital_status is null or marital_status in ('single', 'married', 'divorced', 'widowed', 'other')),
  father_name text,
  mother_name text,
  national_id_number text,
  passport_issue_date date,
  passport_issuing_authority text,
  ai_consent_on date,
  confirmed_by uuid references public.profiles(id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_student_identity_confirmed_by
  on public.student_identity (confirmed_by)
  where confirmed_by is not null;

drop trigger if exists set_student_identity_updated_at on public.student_identity;
create trigger set_student_identity_updated_at
  before update on public.student_identity
  for each row execute function public.set_updated_at();

alter table public.student_identity enable row level security;

create policy student_identity_select_staff
  on public.student_identity for select to authenticated
  using ((select public.is_active_staff()));

create policy student_identity_insert_editor
  on public.student_identity for insert to authenticated
  with check ((select public.is_active_staff()) and public.can_edit_student(student_id));

create policy student_identity_update_editor
  on public.student_identity for update to authenticated
  using ((select public.is_active_staff()) and public.can_edit_student(student_id))
  with check ((select public.is_active_staff()) and public.can_edit_student(student_id));

create policy student_identity_delete_editor
  on public.student_identity for delete to authenticated
  using ((select public.is_active_staff()) and public.can_edit_student(student_id));

-- Audit trigger: records changed field names ONLY, all values masked
create or replace function public.log_student_identity_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  v_new jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  v_key text;
  v_changes jsonb := '{}'::jsonb;
  v_student_id uuid := coalesce(new.student_id, old.student_id);
begin
  for v_key in select jsonb_object_keys(v_old || v_new) loop
    if v_key in ('student_id', 'created_at', 'updated_at', 'confirmed_by', 'confirmed_at') then
      continue;
    end if;
    if v_old->v_key is distinct from v_new->v_key then
      v_changes := v_changes || jsonb_build_object(
        v_key, jsonb_build_object(
          'before', case when v_old->v_key is null or jsonb_typeof(v_old->v_key) = 'null' then null else '"***"'::jsonb end,
          'after', case when v_new->v_key is null or jsonb_typeof(v_new->v_key) = 'null' then null else '"***"'::jsonb end
        )
      );
    end if;
  end loop;

  if v_changes <> '{}'::jsonb then
    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values ((select auth.uid()), 'identity_updated', 'student_identity', v_student_id, v_student_id, v_changes, jsonb_build_object('op', tg_op));
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_log_student_identity_change on public.student_identity;
create trigger trg_log_student_identity_change
  after insert or update or delete on public.student_identity
  for each row execute function public.log_student_identity_change();

-- 2. Shared PDF form templates library (empty forms only — NEVER student data)
create table if not exists public.pdf_form_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) > 0 and char_length(name) <= 200),
  country_id uuid references public.countries(id) on delete set null,
  storage_path text not null unique,
  file_hash text not null unique,
  form_type text not null check (form_type in ('fillable', 'flat')),
  page_count integer not null check (page_count >= 1 and page_count <= 20),
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  mapping jsonb not null default '[]'::jsonb,
  ai_mapped_at timestamptz,
  ai_model text,
  created_by uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pdf_form_templates_country
  on public.pdf_form_templates (country_id)
  where country_id is not null;

create index if not exists idx_pdf_form_templates_created_by
  on public.pdf_form_templates (created_by)
  where created_by is not null;

drop trigger if exists set_pdf_form_templates_updated_at on public.pdf_form_templates;
create trigger set_pdf_form_templates_updated_at
  before update on public.pdf_form_templates
  for each row execute function public.set_updated_at();

alter table public.pdf_form_templates enable row level security;

create policy pdf_form_templates_select_staff
  on public.pdf_form_templates for select to authenticated
  using ((select public.is_active_staff()) and (is_active = true or (select public.is_admin())));

create policy pdf_form_templates_insert_staff
  on public.pdf_form_templates for insert to authenticated
  with check ((select public.is_active_staff()));

create policy pdf_form_templates_update_owner_or_admin
  on public.pdf_form_templates for update to authenticated
  using ((select public.is_active_staff()) and ((select public.is_admin()) or created_by = (select auth.uid())))
  with check ((select public.is_active_staff()) and ((select public.is_admin()) or created_by = (select auth.uid())));

create policy pdf_form_templates_delete_admin
  on public.pdf_form_templates for delete to authenticated
  using ((select public.is_admin()));

-- 3. Saved filled forms linked to a student (stored in student-files/{student_id}/forms/{uuid}.pdf)
create table if not exists public.student_saved_forms (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  template_id uuid references public.pdf_form_templates(id) on delete set null,
  application_id uuid references public.applications(id) on delete set null,
  form_name text not null,
  storage_path text not null unique,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_student_saved_forms_student on public.student_saved_forms (student_id, created_at desc);
create index if not exists idx_student_saved_forms_template on public.student_saved_forms (template_id) where template_id is not null;
create index if not exists idx_student_saved_forms_application on public.student_saved_forms (application_id) where application_id is not null;
create index if not exists idx_student_saved_forms_created_by on public.student_saved_forms (created_by) where created_by is not null;

alter table public.student_saved_forms enable row level security;

create policy student_saved_forms_select_staff
  on public.student_saved_forms for select to authenticated
  using ((select public.is_active_staff()));

create policy student_saved_forms_insert_editor
  on public.student_saved_forms for insert to authenticated
  with check ((select public.is_active_staff()) and public.can_edit_student(student_id));

create policy student_saved_forms_delete_editor
  on public.student_saved_forms for delete to authenticated
  using ((select public.is_active_staff()) and public.can_edit_student(student_id));

-- 4. Private Storage bucket for empty PDF form templates
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pdf-templates', 'pdf-templates', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = array['application/pdf'];

drop policy if exists pdf_templates_select_staff on storage.objects;
drop policy if exists pdf_templates_insert_staff on storage.objects;
drop policy if exists pdf_templates_delete_admin on storage.objects;

create policy pdf_templates_select_staff
  on storage.objects for select to authenticated
  using (bucket_id = 'pdf-templates' and (select public.is_active_staff()));

create policy pdf_templates_insert_staff
  on storage.objects for insert to authenticated
  with check (bucket_id = 'pdf-templates' and (select public.is_active_staff()));

create policy pdf_templates_delete_admin
  on storage.objects for delete to authenticated
  using (bucket_id = 'pdf-templates' and (select public.is_admin()));

-- 5. Allow {student_id}/forms/{uuid}.pdf inside private student-files bucket
create or replace function public.is_valid_student_form_path(object_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select object_name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/forms/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$';
$$;

create or replace function public.can_read_student_bucket_object(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_active_staff()) then
    return false;
  end if;
  return public.is_valid_student_file_path(object_name)
      or public.is_valid_fee_receipt_path(object_name)
      or public.is_valid_student_photo_path(object_name)
      or public.is_valid_student_form_path(object_name);
end;
$$;

create or replace function public.can_write_student_bucket_object(
  object_name text,
  check_parent boolean default true
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts text[];
  v_student_id uuid;
  v_second_id uuid;
begin
  if public.is_valid_student_file_path(object_name) then
    v_parts := string_to_array(object_name, '/');
    v_student_id := v_parts[1]::uuid;
    if not public.can_edit_student(v_student_id) then return false; end if;
    if not check_parent then return true; end if;
    v_second_id := v_parts[2]::uuid;
    return exists (select 1 from public.student_documents sd where sd.id = v_second_id and sd.student_id = v_student_id);
  end if;

  if public.is_valid_fee_receipt_path(object_name) then
    v_parts := string_to_array(object_name, '/');
    v_student_id := v_parts[1]::uuid;
    if not public.can_edit_student(v_student_id) then return false; end if;
    if not check_parent then return true; end if;
    v_second_id := v_parts[3]::uuid;
    return exists (select 1 from public.application_fees af where af.id = v_second_id and af.student_id = v_student_id);
  end if;

  if public.is_valid_student_photo_path(object_name) or public.is_valid_student_form_path(object_name) then
    v_parts := string_to_array(object_name, '/');
    v_student_id := v_parts[1]::uuid;
    return public.can_edit_student(v_student_id);
  end if;

  return false;
end;
$$;

-- 6. Extend log_activity allow-list for Module 16C actions (keeping all existing actions intact)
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
  if v_uid is null or not (select public.is_active_staff()) then
    raise exception 'Forbidden';
  end if;

  if p_action not in (
    'file_download', 'file_view', 'fee_receipt_view', 'fee_receipt_download', 'export',
    'sign_in', 'sign_out', 'password_changed', 'password_reset',
    'university_import', 'university_merge',
    'document_file_reused', 'document_year_added', 'visa_scholarship_reported',
    'student_photo_added', 'student_photo_updated', 'student_photo_deleted',
    'ai_budget_warning_80', 'ai_budget_paused_100', 'ai_budget_resumed',
    'email_assigned', 'email_sync_run', 'email_retention_pruned', 'email_attachment_viewed',
    'email_ai_undone', 'email_ai_accepted', 'email_ai_dismissed',
    'student_task_created', 'student_task_completed', 'student_task_reopened', 'student_task_deleted',
    'catalog_contact_added', 'catalog_contact_updated', 'catalog_contact_deactivated',
    'catalog_suggestion_accepted', 'catalog_suggestion_refused',
    'identity_updated', 'identity_ai_read', 'pdf_form_uploaded', 'pdf_form_mapped', 'pdf_form_filled', 'pdf_form_saved'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_action in (
    'university_import', 'university_merge', 'ai_budget_resumed',
    'email_assigned', 'email_sync_run', 'email_retention_pruned',
    'catalog_contact_added', 'catalog_contact_updated', 'catalog_contact_deactivated',
    'catalog_suggestion_accepted', 'catalog_suggestion_refused'
  ) and not (select public.is_admin()) then
    raise exception 'Only admins can log %', p_action;
  end if;

  if p_entity is null or btrim(p_entity) = '' then
    raise exception 'Entity is required';
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (v_uid, p_action, btrim(p_entity), p_entity_id, p_student_id, '{}'::jsonb, coalesce(p_details, '{}'::jsonb));
end;
$$;

revoke all on function public.log_activity(text, text, uuid, jsonb, uuid) from public;
grant execute on function public.log_activity(text, text, uuid, jsonb, uuid) to authenticated;
