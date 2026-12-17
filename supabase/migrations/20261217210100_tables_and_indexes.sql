-- Staff profiles (1:1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.staff_role not null default 'employee',
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Destination countries (deactivated, never deleted)
create table public.countries (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_fr text not null,
  name_en text not null,
  name_ar text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Study levels (deactivated, never deleted)
create table public.levels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_fr text not null,
  name_en text not null,
  name_ar text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Document types (deactivated, never deleted)
create table public.document_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_fr text not null,
  name_en text not null,
  name_ar text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Required documents matrix per country + level
create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references public.countries(id) on delete restrict,
  level_id uuid not null references public.levels(id) on delete restrict,
  document_type_id uuid not null references public.document_types(id) on delete restrict,
  needs_translation boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (country_id, level_id, document_type_id)
);

-- Application settings
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Students
create table public.students (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  name_ar text,
  phone text,
  email text,
  application_email text,
  address text,
  passport_number text,
  passport_expiry date,
  country_id uuid not null references public.countries(id) on delete restrict,
  level_id uuid not null references public.levels(id) on delete restrict,
  status public.student_file_status not null default 'open',
  registered_on date not null default ((now() at time zone 'Africa/Tunis')::date),
  note text,
  search_text text not null default '',
  created_by uuid not null references public.profiles(id) on delete restrict,
  assigned_to uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Student checklist documents
create table public.student_documents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  document_type_id uuid not null references public.document_types(id) on delete restrict,
  is_required boolean not null default true,
  needs_translation boolean not null default false,
  status public.document_status not null default 'missing',
  rejection_reason text,
  status_changed_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, document_type_id),
  unique (id, student_id),
  constraint rejected_requires_reason check (
    status <> 'rejected'
    or (rejection_reason is not null and btrim(rejection_reason) <> '')
  )
);

-- Uploaded files linked to student_documents
create table public.document_files (
  id uuid primary key default gen_random_uuid(),
  student_document_id uuid not null,
  student_id uuid not null,
  kind public.document_file_kind not null default 'original',
  storage_path text not null unique,
  mime_type text not null check (
    mime_type in ('application/pdf', 'image/jpeg', 'image/png')
  ),
  size integer not null check (size > 0 and size <= 10485760),
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (student_document_id, student_id)
    references public.student_documents(id, student_id)
    on delete cascade
);

-- Audit log (no sensitive values stored)
create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes
create index idx_requirements_country_level on public.requirements (country_id, level_id);
create index idx_requirements_doc_type on public.requirements (document_type_id);

create index idx_students_country on public.students (country_id);
create index idx_students_level on public.students (level_id);
create index idx_students_assigned_to on public.students (assigned_to);
create index idx_students_created_by on public.students (created_by);
create index idx_students_registered_on on public.students (registered_on desc);
create index idx_students_status on public.students (status);
create index idx_students_search_trgm on public.students using gin (search_text extensions.gin_trgm_ops);

create index idx_student_documents_student on public.student_documents (student_id);
create index idx_student_documents_status on public.student_documents (status);
create index idx_student_documents_doc_type on public.student_documents (document_type_id);

create index idx_document_files_student_doc on public.document_files (student_document_id);
create index idx_document_files_student on public.document_files (student_id);
create index idx_document_files_uploaded_by on public.document_files (uploaded_by);

create index idx_activity_log_created_at on public.activity_log (created_at desc);
create index idx_activity_log_actor on public.activity_log (actor_id);
create index idx_activity_log_entity on public.activity_log (entity, entity_id);

-- updated_at triggers
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger set_countries_updated_at
  before update on public.countries
  for each row execute function public.set_updated_at();

create trigger set_levels_updated_at
  before update on public.levels
  for each row execute function public.set_updated_at();

create trigger set_document_types_updated_at
  before update on public.document_types
  for each row execute function public.set_updated_at();

create trigger set_requirements_updated_at
  before update on public.requirements
  for each row execute function public.set_updated_at();

create trigger set_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

create trigger set_students_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

create trigger set_student_documents_updated_at
  before update on public.student_documents
  for each row execute function public.set_updated_at();
