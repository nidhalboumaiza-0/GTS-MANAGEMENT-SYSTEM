-- Module 8D: Rule 22 document types (one_per_year + is_sensitive),
-- visa_types & visa_requirements, scholarships & scholarship_requirements,
-- visa_scholarship_reports, student_files, multi-file checklists, and document reuse.

-- 1. Extend document_types for one-per-year transcripts & sensitive financial documents
alter table public.document_types
  add column if not exists one_per_year boolean not null default false,
  add column if not exists is_sensitive boolean not null default false;

create index if not exists idx_document_types_sensitive
  on public.document_types (is_sensitive)
  where is_sensitive = true;

-- Preserve existing 4 codes' IDs and update ordering / flags, then add Rule 22 types
insert into public.document_types (
  code,
  name_fr,
  name_en,
  name_ar,
  is_active,
  sort_order,
  one_per_year,
  is_sensitive
)
values
  ('baccalaureate', 'Diplôme du Baccalauréat', 'Baccalaureate diploma', 'شهادة البكالوريا', true, 1, false, false),
  ('baccalaureate_transcript', 'Relevé de notes du Baccalauréat', 'Baccalaureate transcript', 'كشف أعداد البكالوريا', true, 2, false, false),
  ('id_card', 'Carte d''identité nationale', 'National ID card', 'بطاقة التعريف الوطنية', true, 3, false, false),
  ('passport', 'Passeport', 'Passport', 'جواز السفر', true, 4, false, false),
  ('birth_certificate', 'Extrait de naissance', 'Birth certificate', 'مضمون ولادة', true, 5, false, false),
  ('id_photo', 'Photo d''identité', 'ID photo', 'صورة شمسية', true, 6, false, false),
  ('licence_diploma', 'Diplôme de Licence', 'Bachelor diploma', 'شهادة الإجازة', true, 7, false, false),
  ('licence_transcript', 'Relevé de notes de Licence', 'Bachelor transcript', 'كشف أعداد الإجازة', true, 8, true, false),
  ('master_diploma', 'Diplôme de Master', 'Master diploma', 'شهادة الماجستير', true, 9, false, false),
  ('master_transcript', 'Relevé de notes de Master', 'Master transcript', 'كشف أعداد الماجستير', true, 10, true, false),
  ('engineering_diploma', 'Diplôme d''Ingénieur', 'Engineering diploma', 'شهادة مهندس', true, 11, false, false),
  ('engineering_transcript', 'Relevé de notes d''Ingénieur', 'Engineering transcript', 'كشف أعداد الهندسة', true, 12, true, false),
  ('academic_transcript', 'Relevé de notes universitaire', 'University transcript', 'كشف أعداد جامعي', true, 13, true, false),
  ('cv', 'CV', 'Curriculum vitae (CV)', 'السيرة الذاتية', true, 14, false, false),
  ('motivation_letter', 'Lettre de motivation', 'Motivation letter', 'رسالة الدافع', true, 15, false, false),
  ('recommendation_letter', 'Lettre de recommandation', 'Recommendation letter', 'رسالة توصية', true, 16, false, false),
  ('language_certificate', 'Attestation de langue', 'Language certificate', 'شهادة إتقان اللغة', true, 17, false, false),
  ('acceptance_letter', 'Attestation d''acceptation / d''inscription', 'Acceptance / enrolment letter', 'شهادة قبول أو ترسيم جامعي', true, 18, false, false),
  ('platform_certificate', 'Attestation Campus France / plateforme', 'Platform certificate (Campus France / Universitaly...)', 'شهادة المنصة الجامعية (كامبوس فرانس / يونيفرزيتالي)', true, 19, false, false),
  ('income_declaration', 'Déclaration de revenus des parents / garant', 'Parents'' or guarantor''s income declaration', 'تصريح بالدخل (الوالدين أو الكفيل)', true, 20, false, true),
  ('bank_statement', 'Relevé bancaire / justificatif de ressources', 'Bank statement / proof of financial means', 'كشف حساب بنكي / إثبات الموارد المالية', true, 21, false, true),
  ('blocked_account', 'Attestation de compte bloqué', 'Blocked account certificate', 'شهادة حساب بنكي مجمد', true, 22, false, true),
  ('scholarship_letter', 'Attestation de bourse / financement', 'Scholarship or funding letter', 'شهادة منحة أو تمويل', true, 23, false, true),
  ('proof_of_accommodation', 'Attestation d''hébergement', 'Proof of accommodation', 'شهادة سكن أو إيواء', true, 24, false, false),
  ('health_insurance', 'Assurance maladie / voyage', 'Health / travel insurance', 'تأمين صحي / سفر', true, 25, false, false),
  ('criminal_record', 'Bulletin n°3 (Casier judiciaire)', 'Criminal record extract (Bulletin n°3)', 'بطاقة عدد 3 (السجل العدلي)', true, 26, false, false),
  ('medical_certificate', 'Certificat médical', 'Medical certificate', 'شهادة طبية', true, 27, false, false)
on conflict (code) do update
  set sort_order = excluded.sort_order,
      one_per_year = excluded.one_per_year,
      is_sensitive = excluded.is_sensitive;

-- 2. Visa entries + visa_requirements
create table public.visa_types (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references public.countries(id) on delete cascade,
  visa_type text not null,
  visa_name text,
  docs_source_visa_type_id uuid references public.visa_types(id) on delete set null,
  visa_fee text,
  other_fees text,
  processing_time text,
  financial_requirement text,
  where_to_apply text,
  how_to_apply text,
  after_arrival text,
  notes text,
  source text,
  source_urls jsonb not null default '[]'::jsonb,
  raw_required_documents jsonb not null default '[]'::jsonb,
  last_checked_at date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (country_id, visa_type)
);

create table public.visa_requirements (
  id uuid primary key default gen_random_uuid(),
  visa_type_id uuid not null references public.visa_types(id) on delete cascade,
  country_id uuid not null references public.countries(id) on delete cascade,
  visa_type text not null,
  document_type_id uuid not null references public.document_types(id) on delete restrict,
  needs_translation boolean not null default false,
  legalisation_or_apostille boolean,
  applies_to text,
  source_label text,
  notes text,
  source text,
  last_checked_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (visa_type_id, document_type_id),
  unique (country_id, visa_type, document_type_id)
);

-- 3. Scholarships + scholarship_requirements
create table public.scholarships (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  provider text,
  country_id uuid references public.countries(id) on delete set null,
  country_label text,
  university_id uuid references public.universities(id) on delete set null,
  university_name_raw text,
  levels text[] not null default '{}',
  fields text,
  study_field_ids uuid[] not null default '{}',
  is_all_fields boolean not null default false,
  is_mesrs boolean not null default false,
  amount_text text,
  duration_text text,
  deadline_text text,
  url text,
  eligibility_for_tunisians text,
  how_to_apply text,
  notes text,
  source text,
  source_urls jsonb not null default '[]'::jsonb,
  raw_required_documents jsonb not null default '[]'::jsonb,
  last_checked_at date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.scholarship_requirements (
  id uuid primary key default gen_random_uuid(),
  scholarship_id uuid not null references public.scholarships(id) on delete cascade,
  document_type_id uuid not null references public.document_types(id) on delete restrict,
  needs_translation boolean not null default false,
  legalisation_or_apostille boolean,
  applies_to text,
  source_label text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (scholarship_id, document_type_id)
);

-- 4. Outdated info reports for visas and scholarships
create table public.visa_scholarship_reports (
  id uuid primary key default gen_random_uuid(),
  visa_type_id uuid references public.visa_types(id) on delete cascade,
  scholarship_id uuid references public.scholarships(id) on delete cascade,
  reported_by uuid not null references public.profiles(id) on delete restrict,
  message text not null check (char_length(btrim(message)) > 0 and char_length(message) <= 1000),
  status text not null default 'open' check (status in ('open', 'fixed', 'dismissed')),
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_vs_report_target check (num_nonnulls(visa_type_id, scholarship_id) = 1)
);

-- 5. Student files (application, visa, scholarship)
create table public.student_files (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null check (kind in ('application', 'visa', 'scholarship')),
  country_id uuid references public.countries(id) on delete set null,
  visa_type_id uuid references public.visa_types(id) on delete restrict,
  visa_type text,
  scholarship_id uuid references public.scholarships(id) on delete restrict,
  status public.student_file_status not null default 'open',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_student_file_kind_targets check (
    (kind = 'application' and visa_type_id is null and scholarship_id is null)
    or (kind = 'visa' and visa_type_id is not null and scholarship_id is null)
    or (kind = 'scholarship' and scholarship_id is not null and visa_type_id is null)
  )
);

create unique index idx_student_files_one_application
  on public.student_files (student_id)
  where kind = 'application';

create unique index idx_student_files_unique_visa
  on public.student_files (student_id, visa_type_id)
  where kind = 'visa';

create unique index idx_student_files_unique_scholarship
  on public.student_files (student_id, scholarship_id)
  where kind = 'scholarship';

-- Indexes for new tables
create index idx_visa_types_country on public.visa_types (country_id, is_active);
create index idx_visa_reqs_visa on public.visa_requirements (visa_type_id);
create index idx_visa_reqs_country_type on public.visa_requirements (country_id, visa_type);
create index idx_scholarships_country on public.scholarships (country_id, is_active);
create index idx_scholarships_univ on public.scholarships (university_id) where university_id is not null;
create index idx_scholarships_mesrs on public.scholarships (is_mesrs) where is_mesrs = true;
create index idx_scholarships_levels on public.scholarships using gin (levels);
create index idx_scholarships_fields on public.scholarships using gin (study_field_ids);
create index idx_scholarship_reqs_sch on public.scholarship_requirements (scholarship_id);
create index idx_vs_reports_status on public.visa_scholarship_reports (status, created_at desc);
create index idx_student_files_student on public.student_files (student_id, kind);

-- updated_at triggers
create trigger set_visa_types_updated_at
  before update on public.visa_types
  for each row execute function public.set_updated_at();

create trigger set_visa_requirements_updated_at
  before update on public.visa_requirements
  for each row execute function public.set_updated_at();

create trigger set_scholarships_updated_at
  before update on public.scholarships
  for each row execute function public.set_updated_at();

create trigger set_scholarship_requirements_updated_at
  before update on public.scholarship_requirements
  for each row execute function public.set_updated_at();

create trigger set_visa_scholarship_reports_updated_at
  before update on public.visa_scholarship_reports
  for each row execute function public.set_updated_at();

create trigger set_student_files_updated_at
  before update on public.student_files
  for each row execute function public.set_updated_at();

-- 6. Migrate existing student checklists into application student_files + support year_label
insert into public.student_files (
  student_id,
  kind,
  country_id,
  status,
  created_by,
  created_at,
  updated_at
)
select
  s.id,
  'application',
  s.country_id,
  case
    when s.status = 'completed' then 'completed'::public.student_file_status
    else 'open'::public.student_file_status
  end,
  s.created_by,
  s.created_at,
  now()
from public.students s
where not exists (
  select 1 from public.student_files sf
  where sf.student_id = s.id and sf.kind = 'application'
);

alter table public.student_documents
  add column if not exists student_file_id uuid references public.student_files(id) on delete cascade,
  add column if not exists year_label text;

update public.student_documents sd
set student_file_id = sf.id
from public.student_files sf
where sf.student_id = sd.student_id
  and sf.kind = 'application'
  and sd.student_file_id is null;

alter table public.student_documents
  alter column student_file_id set not null;

alter table public.student_documents
  drop constraint if exists student_documents_student_id_document_type_id_key;

alter table public.student_documents
  drop constraint if exists student_documents_file_type_year_unique;

alter table public.student_documents
  add constraint student_documents_file_type_year_unique
  unique nulls not distinct (student_file_id, document_type_id, year_label);

alter table public.student_documents
  drop constraint if exists chk_student_documents_year_label_trimmed;

alter table public.student_documents
  add constraint chk_student_documents_year_label_trimmed check (
    year_label is null
    or (btrim(year_label) <> '' and char_length(year_label) <= 40)
  );

create index if not exists idx_student_documents_file on public.student_documents (student_file_id);

-- Guard student_documents consistency with parent student_file and one_per_year
create or replace function public.before_student_document_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file_student_id uuid;
  v_one_per_year boolean;
begin
  select sf.student_id into v_file_student_id
  from public.student_files sf
  where sf.id = new.student_file_id;

  if v_file_student_id is null then
    raise exception 'Invalid student_file_id';
  end if;

  if new.student_id <> v_file_student_id then
    raise exception 'student_documents.student_id must match parent student_file.student_id';
  end if;

  if new.year_label is not null then
    new.year_label := btrim(new.year_label);
    select dt.one_per_year into v_one_per_year
    from public.document_types dt
    where dt.id = new.document_type_id;

    if not coalesce(v_one_per_year, false) then
      raise exception 'year_label is only allowed on one_per_year document types';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_before_student_document_write on public.student_documents;
create trigger trg_before_student_document_write
  before insert or update on public.student_documents
  for each row execute function public.before_student_document_write();

-- 7. Support reusing the same Storage file across multiple student_documents of the same student
alter table public.document_files
  drop constraint if exists document_files_storage_path_key;

alter table public.document_files
  add column if not exists reused_from_file_id uuid references public.document_files(id) on delete set null;

create index if not exists idx_document_files_storage_path
  on public.document_files (storage_path);

create or replace function public.before_document_file_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src_student_id uuid;
  v_src_storage_path text;
begin
  if new.reused_from_file_id is not null then
    select df.student_id, df.storage_path
    into v_src_student_id, v_src_storage_path
    from public.document_files df
    where df.id = new.reused_from_file_id;

    if v_src_student_id is null then
      raise exception 'Source document_file not found';
    end if;
    if v_src_student_id <> new.student_id then
      raise exception 'Reused file must belong to the same student';
    end if;
    if v_src_storage_path <> new.storage_path then
      raise exception 'Reused storage_path mismatch';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_before_document_file_insert on public.document_files;
create trigger trg_before_document_file_insert
  before insert on public.document_files
  for each row execute function public.before_document_file_insert();

-- Helper for AI/export sensitive exclusion (Rule 22)
create or replace function public.is_sensitive_document_type(p_document_type_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select dt.is_sensitive from public.document_types dt where dt.id = p_document_type_id),
    false
  );
$$;

-- 8. RLS for new tables
alter table public.visa_types enable row level security;
alter table public.visa_requirements enable row level security;
alter table public.scholarships enable row level security;
alter table public.scholarship_requirements enable row level security;
alter table public.visa_scholarship_reports enable row level security;
alter table public.student_files enable row level security;

create policy visa_types_select_active_staff
  on public.visa_types for select
  to authenticated
  using (public.is_active_staff());

create policy visa_types_manage_admin
  on public.visa_types for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy visa_requirements_select_active_staff
  on public.visa_requirements for select
  to authenticated
  using (public.is_active_staff());

create policy visa_requirements_manage_admin
  on public.visa_requirements for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy scholarships_select_active_staff
  on public.scholarships for select
  to authenticated
  using (public.is_active_staff());

create policy scholarships_manage_admin
  on public.scholarships for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy scholarship_requirements_select_active_staff
  on public.scholarship_requirements for select
  to authenticated
  using (public.is_active_staff());

create policy scholarship_requirements_manage_admin
  on public.scholarship_requirements for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy vs_reports_select_active_staff
  on public.visa_scholarship_reports for select
  to authenticated
  using (public.is_active_staff());

create policy vs_reports_insert_staff
  on public.visa_scholarship_reports for insert
  to authenticated
  with check (public.is_active_staff() and reported_by = auth.uid());

create policy vs_reports_update_admin
  on public.visa_scholarship_reports for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy vs_reports_delete_admin
  on public.visa_scholarship_reports for delete
  to authenticated
  using (public.is_admin());

create policy student_files_select_active_staff
  on public.student_files for select
  to authenticated
  using (public.is_active_staff());

create policy student_files_insert_authorized
  on public.student_files for insert
  to authenticated
  with check (public.can_edit_student(student_id) and kind <> 'application');

create policy student_files_update_authorized
  on public.student_files for update
  to authenticated
  using (public.can_edit_student(student_id))
  with check (public.can_edit_student(student_id));

create policy student_files_delete_authorized
  on public.student_files for delete
  to authenticated
  using (public.can_edit_student(student_id) and kind <> 'application');

-- Allow employees editing a student to delete optional additional yearly rows they added
drop policy if exists student_documents_delete_admin on public.student_documents;
create policy student_documents_delete_authorized
  on public.student_documents for delete
  to authenticated
  using (
    public.is_admin()
    or (public.can_edit_student(student_id) and not is_required)
  );

-- 9. Update recompute & sync triggers so application status ignores visa/scholarship files (Rule 7 + 21)
create or replace function public.recompute_student_file_status(target_file_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file record;
  v_student_status public.student_file_status;
  total_required integer;
  unvalidated_required integer;
  target_status public.student_file_status;
begin
  select sf.id, sf.student_id, sf.kind, sf.status
  into v_file
  from public.student_files sf
  where sf.id = target_file_id;

  if not found or v_file.status = 'archived' then
    return;
  end if;

  select
    count(*) filter (where sd.is_required),
    count(*) filter (where sd.is_required and sd.status <> 'validated')
  into total_required, unvalidated_required
  from public.student_documents sd
  where sd.student_file_id = target_file_id;

  if total_required > 0 and unvalidated_required = 0 then
    target_status := 'completed';
  else
    target_status := 'open';
  end if;

  if v_file.status is distinct from target_status then
    update public.student_files
    set status = target_status,
        updated_at = now()
    where id = target_file_id;
  end if;

  if v_file.kind = 'application' then
    select s.status into v_student_status
    from public.students s
    where s.id = v_file.student_id;

    if found and v_student_status <> 'archived' and v_student_status is distinct from target_status then
      perform set_config('app.internal_student_status_update', 'on', true);
      update public.students
      set status = target_status,
          updated_at = now()
      where id = v_file.student_id;
      perform set_config('app.internal_student_status_update', 'off', true);
    end if;
  end if;
end;
$$;

create or replace function public.recompute_student_status(target_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app_file_id uuid;
begin
  select sf.id into v_app_file_id
  from public.student_files sf
  where sf.student_id = target_student_id
    and sf.kind = 'application'
  limit 1;

  if v_app_file_id is not null then
    perform public.recompute_student_file_status(v_app_file_id);
  end if;
end;
$$;

create or replace function public.on_student_document_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_student_file_status(old.student_file_id);
    return old;
  end if;

  perform public.recompute_student_file_status(new.student_file_id);
  return new;
end;
$$;

create or replace function public.sync_student_checklist_from_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app_file_id uuid;
begin
  if tg_op = 'INSERT' then
    insert into public.student_files (
      student_id,
      kind,
      country_id,
      status,
      created_by
    )
    values (
      new.id,
      'application',
      new.country_id,
      'open',
      new.created_by
    )
    on conflict (student_id) where kind = 'application' do update
      set country_id = excluded.country_id,
          updated_at = now()
    returning id into v_app_file_id;

    insert into public.student_documents (
      student_id,
      student_file_id,
      document_type_id,
      year_label,
      is_required,
      needs_translation,
      status
    )
    select
      new.id,
      v_app_file_id,
      r.document_type_id,
      null,
      true,
      r.needs_translation,
      'missing'
    from public.requirements r
    join public.document_types dt on dt.id = r.document_type_id
    where r.country_id = new.country_id
      and r.level_id = new.level_id
      and dt.is_active = true
    on conflict (student_file_id, document_type_id, year_label) do nothing;

    perform public.recompute_student_file_status(v_app_file_id);
    return new;
  end if;

  if tg_op = 'UPDATE' and (
    new.country_id is distinct from old.country_id
    or new.level_id is distinct from old.level_id
  ) then
    select sf.id into v_app_file_id
    from public.student_files sf
    where sf.student_id = new.id
      and sf.kind = 'application';

    if v_app_file_id is null then
      insert into public.student_files (student_id, kind, country_id, status, created_by)
      values (new.id, 'application', new.country_id, 'open', new.created_by)
      returning id into v_app_file_id;
    else
      update public.student_files
      set country_id = new.country_id,
          updated_at = now()
      where id = v_app_file_id;
    end if;

    insert into public.student_documents (
      student_id,
      student_file_id,
      document_type_id,
      year_label,
      is_required,
      needs_translation,
      status
    )
    select
      new.id,
      v_app_file_id,
      r.document_type_id,
      null,
      true,
      r.needs_translation,
      'missing'
    from public.requirements r
    join public.document_types dt on dt.id = r.document_type_id
    where r.country_id = new.country_id
      and r.level_id = new.level_id
      and dt.is_active = true
    on conflict (student_file_id, document_type_id, year_label) do update
      set is_required = true,
          needs_translation = excluded.needs_translation,
          updated_at = now();

    -- Only clean up unused rows inside the application file (never touch visa or scholarship files)
    delete from public.student_documents sd
    where sd.student_file_id = v_app_file_id
      and sd.year_label is null
      and sd.status = 'missing'
      and not exists (
        select 1 from public.document_files df
        where df.student_document_id = sd.id
      )
      and not exists (
        select 1
        from public.requirements r
        join public.document_types dt on dt.id = r.document_type_id
        where r.country_id = new.country_id
          and r.level_id = new.level_id
          and r.document_type_id = sd.document_type_id
          and dt.is_active = true
      );

    update public.student_documents sd
    set is_required = false,
        updated_at = now()
    where sd.student_file_id = v_app_file_id
      and sd.is_required = true
      and not exists (
        select 1
        from public.requirements r
        join public.document_types dt on dt.id = r.document_type_id
        where r.country_id = new.country_id
          and r.level_id = new.level_id
          and r.document_type_id = sd.document_type_id
          and dt.is_active = true
      );

    perform public.recompute_student_file_status(v_app_file_id);
  end if;

  return new;
end;
$$;

create or replace function public.sync_open_files_on_requirement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected_file record;
begin
  if tg_op = 'INSERT' or tg_op = 'UPDATE' then
    insert into public.student_documents (
      student_id,
      student_file_id,
      document_type_id,
      year_label,
      is_required,
      needs_translation,
      status
    )
    select
      s.id,
      sf.id,
      new.document_type_id,
      null,
      true,
      new.needs_translation,
      'missing'
    from public.students s
    join public.student_files sf
      on sf.student_id = s.id and sf.kind = 'application'
    join public.document_types dt
      on dt.id = new.document_type_id
    where s.country_id = new.country_id
      and s.level_id = new.level_id
      and s.status = 'open'
      and dt.is_active = true
    on conflict (student_file_id, document_type_id, year_label) do update
      set is_required = true,
          needs_translation = excluded.needs_translation,
          updated_at = now();

    for affected_file in
      select sf.id as file_id
      from public.students s
      join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
      where s.country_id = new.country_id
        and s.level_id = new.level_id
        and s.status = 'open'
    loop
      perform public.recompute_student_file_status(affected_file.file_id);
    end loop;

    return new;
  end if;

  if tg_op = 'DELETE' then
    update public.student_documents sd
    set is_required = false,
        updated_at = now()
    from public.students s
    join public.student_files sf
      on sf.student_id = s.id and sf.kind = 'application'
    where sd.student_file_id = sf.id
      and s.country_id = old.country_id
      and s.level_id = old.level_id
      and s.status = 'open'
      and sd.document_type_id = old.document_type_id
      and sd.is_required = true;

    for affected_file in
      select sf.id as file_id
      from public.students s
      join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
      where s.country_id = old.country_id
        and s.level_id = old.level_id
        and s.status = 'open'
    loop
      perform public.recompute_student_file_status(affected_file.file_id);
    end loop;

    return old;
  end if;

  return null;
end;
$$;

-- 10. RPCs for creating visa / scholarship files, yearly docs, and 1-click document reuse
create or replace function public.create_visa_student_file(
  p_student_id uuid,
  p_visa_type_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_visa record;
  v_docs_source_id uuid;
  v_file_id uuid;
begin
  if v_uid is null or not public.can_edit_student(p_student_id) then
    raise exception 'Forbidden';
  end if;

  select vt.id, vt.country_id, vt.visa_type, vt.docs_source_visa_type_id
  into v_visa
  from public.visa_types vt
  where vt.id = p_visa_type_id and vt.is_active = true;

  if not found then
    raise exception 'Visa type not found';
  end if;

  if exists (
    select 1 from public.student_files sf
    where sf.student_id = p_student_id
      and sf.kind = 'visa'
      and sf.visa_type_id = p_visa_type_id
  ) then
    raise exception 'Visa file already exists for this student';
  end if;

  insert into public.student_files (
    student_id,
    kind,
    country_id,
    visa_type_id,
    visa_type,
    status,
    created_by
  )
  values (
    p_student_id,
    'visa',
    v_visa.country_id,
    v_visa.id,
    v_visa.visa_type,
    'open',
    v_uid
  )
  returning id into v_file_id;

  v_docs_source_id := coalesce(v_visa.docs_source_visa_type_id, v_visa.id);

  insert into public.student_documents (
    student_id,
    student_file_id,
    document_type_id,
    year_label,
    is_required,
    needs_translation,
    status,
    note
  )
  select
    p_student_id,
    v_file_id,
    vr.document_type_id,
    null,
    true,
    vr.needs_translation,
    'missing',
    vr.notes
  from public.visa_requirements vr
  join public.document_types dt on dt.id = vr.document_type_id
  where vr.visa_type_id = v_docs_source_id
    and dt.is_active = true
  on conflict (student_file_id, document_type_id, year_label) do nothing;

  perform public.recompute_student_file_status(v_file_id);
  return v_file_id;
end;
$$;

revoke all on function public.create_visa_student_file(uuid, uuid) from public;
grant execute on function public.create_visa_student_file(uuid, uuid) to authenticated;

create or replace function public.create_scholarship_student_file(
  p_student_id uuid,
  p_scholarship_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sch record;
  v_student_country_id uuid;
  v_file_id uuid;
begin
  if v_uid is null or not public.can_edit_student(p_student_id) then
    raise exception 'Forbidden';
  end if;

  select sc.id, sc.country_id
  into v_sch
  from public.scholarships sc
  where sc.id = p_scholarship_id;

  if not found then
    raise exception 'Scholarship not found';
  end if;

  if exists (
    select 1 from public.student_files sf
    where sf.student_id = p_student_id
      and sf.kind = 'scholarship'
      and sf.scholarship_id = p_scholarship_id
  ) then
    raise exception 'Scholarship file already exists for this student';
  end if;

  select s.country_id into v_student_country_id from public.students s where s.id = p_student_id;

  insert into public.student_files (
    student_id,
    kind,
    country_id,
    scholarship_id,
    status,
    created_by
  )
  values (
    p_student_id,
    'scholarship',
    coalesce(v_sch.country_id, v_student_country_id),
    v_sch.id,
    'open',
    v_uid
  )
  returning id into v_file_id;

  insert into public.student_documents (
    student_id,
    student_file_id,
    document_type_id,
    year_label,
    is_required,
    needs_translation,
    status,
    note
  )
  select
    p_student_id,
    v_file_id,
    sr.document_type_id,
    null,
    true,
    sr.needs_translation,
    'missing',
    sr.notes
  from public.scholarship_requirements sr
  join public.document_types dt on dt.id = sr.document_type_id
  where sr.scholarship_id = v_sch.id
    and dt.is_active = true
  on conflict (student_file_id, document_type_id, year_label) do nothing;

  perform public.recompute_student_file_status(v_file_id);
  return v_file_id;
end;
$$;

revoke all on function public.create_scholarship_student_file(uuid, uuid) from public;
grant execute on function public.create_scholarship_student_file(uuid, uuid) to authenticated;

create or replace function public.add_yearly_student_document(
  p_student_file_id uuid,
  p_document_type_id uuid,
  p_year_label text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_file record;
  v_dt record;
  v_year text := btrim(coalesce(p_year_label, ''));
  v_needs_trans boolean := false;
  v_doc_id uuid;
begin
  select sf.id, sf.student_id, sf.status
  into v_file
  from public.student_files sf
  where sf.id = p_student_file_id;

  if not found then
    raise exception 'Student file not found';
  end if;
  if v_uid is null or not public.can_edit_student(v_file.student_id) then
    raise exception 'Forbidden';
  end if;
  if v_year = '' or char_length(v_year) > 40 then
    raise exception 'Invalid year_label';
  end if;

  select dt.id, dt.one_per_year, dt.is_active
  into v_dt
  from public.document_types dt
  where dt.id = p_document_type_id;

  if not found or not v_dt.is_active then
    raise exception 'Document type not found or inactive';
  end if;
  if not v_dt.one_per_year then
    raise exception 'Document type does not support yearly entries';
  end if;

  select coalesce(bool_or(sd.needs_translation), false)
  into v_needs_trans
  from public.student_documents sd
  where sd.student_file_id = p_student_file_id
    and sd.document_type_id = p_document_type_id;

  insert into public.student_documents (
    student_id,
    student_file_id,
    document_type_id,
    year_label,
    is_required,
    needs_translation,
    status
  )
  values (
    v_file.student_id,
    p_student_file_id,
    p_document_type_id,
    v_year,
    false,
    v_needs_trans,
    'missing'
  )
  returning id into v_doc_id;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, details)
  values (
    v_uid,
    'document_year_added',
    'student_documents',
    v_doc_id,
    v_file.student_id,
    jsonb_build_object(
      'student_file_id', p_student_file_id,
      'document_type_id', p_document_type_id,
      'year_label', v_year
    )
  );

  return v_doc_id;
end;
$$;

revoke all on function public.add_yearly_student_document(uuid, uuid, text) from public;
grant execute on function public.add_yearly_student_document(uuid, uuid, text) to authenticated;

create or replace function public.reuse_student_document_files(
  p_target_student_document_id uuid,
  p_source_student_document_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target record;
  v_source record;
  v_inserted integer := 0;
  v_has_orig boolean := false;
  v_has_trans boolean := false;
begin
  select sd.id, sd.student_id, sd.student_file_id, sd.document_type_id, sd.status, sd.needs_translation
  into v_target
  from public.student_documents sd
  where sd.id = p_target_student_document_id;

  if not found then
    raise exception 'Target document not found';
  end if;

  if v_uid is null or not public.can_edit_student(v_target.student_id) then
    raise exception 'Forbidden';
  end if;

  select sd.id, sd.student_id, sd.student_file_id, sd.document_type_id, sd.status
  into v_source
  from public.student_documents sd
  where sd.id = p_source_student_document_id;

  if not found then
    raise exception 'Source document not found';
  end if;

  if v_source.student_id <> v_target.student_id then
    raise exception 'Source and target must belong to the same student';
  end if;

  if v_source.document_type_id <> v_target.document_type_id then
    raise exception 'Source and target document types must match';
  end if;

  if v_source.id = v_target.id then
    raise exception 'Source and target documents must differ';
  end if;

  with copied as (
    insert into public.document_files (
      student_document_id,
      student_id,
      kind,
      original_name,
      storage_path,
      mime_type,
      size,
      uploaded_by,
      reused_from_file_id
    )
    select
      v_target.id,
      v_target.student_id,
      df.kind,
      df.original_name,
      df.storage_path,
      df.mime_type,
      df.size,
      v_uid,
      coalesce(df.reused_from_file_id, df.id)
    from public.document_files df
    where df.student_document_id = v_source.id
      and not exists (
        select 1 from public.document_files existing
        where existing.student_document_id = v_target.id
          and existing.storage_path = df.storage_path
          and existing.kind = df.kind
      )
    returning id
  )
  select count(*) into v_inserted from copied;

  if v_inserted = 0 and not exists (
    select 1 from public.document_files df where df.student_document_id = v_source.id
  ) then
    raise exception 'Source document has no uploaded files to reuse';
  end if;

  select exists (
    select 1 from public.document_files df where df.student_document_id = v_target.id and df.kind = 'original'
  ) into v_has_orig;

  select exists (
    select 1 from public.document_files df where df.student_document_id = v_target.id and df.kind = 'translation'
  ) into v_has_trans;

  -- Advance target status along Rule 6 transitions cleanly
  if v_has_orig and v_target.status in ('missing', 'rejected') then
    update public.student_documents
    set status = 'received', updated_at = now()
    where id = v_target.id;
    v_target.status := 'received';
  end if;

  if v_target.status = 'received' then
    if v_target.needs_translation then
      update public.student_documents
      set status = 'to_translate', updated_at = now()
      where id = v_target.id;
      v_target.status := 'to_translate';

      if v_has_trans then
        update public.student_documents
        set status = 'translated', updated_at = now()
        where id = v_target.id;
        v_target.status := 'translated';
      end if;
    end if;
  end if;

  if v_source.status = 'validated' then
    if v_target.status = 'received' and not v_target.needs_translation then
      update public.student_documents
      set status = 'validated', updated_at = now()
      where id = v_target.id;
    elsif v_target.status = 'translated' then
      update public.student_documents
      set status = 'validated', updated_at = now()
      where id = v_target.id;
    end if;
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, details)
  values (
    v_uid,
    'document_file_reused',
    'student_documents',
    v_target.id,
    v_target.student_id,
    jsonb_build_object(
      'target_document_id', v_target.id,
      'target_file_id', v_target.student_file_id,
      'source_document_id', v_source.id,
      'source_file_id', v_source.student_file_id,
      'document_type_id', v_target.document_type_id,
      'files_linked', v_inserted
    )
  );

  return v_inserted;
end;
$$;

revoke all on function public.reuse_student_document_files(uuid, uuid) from public;
grant execute on function public.reuse_student_document_files(uuid, uuid) to authenticated;

-- 11. Activity logging for student_files & updated log_activity allow-list
create or replace function public.log_student_files_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_student_id uuid := coalesce(new.student_id, old.student_id);
  v_student_name text;
  v_scholarship_name text;
  v_action text;
  v_details jsonb;
begin
  if v_actor is null then
    return coalesce(new, old);
  end if;
  if coalesce(new.kind, old.kind) = 'application' then
    return coalesce(new, old);
  end if;

  select btrim(s.first_name || ' ' || s.last_name)
  into v_student_name
  from public.students s
  where s.id = v_student_id;

  if coalesce(new.scholarship_id, old.scholarship_id) is not null then
    select sc.name into v_scholarship_name
    from public.scholarships sc
    where sc.id = coalesce(new.scholarship_id, old.scholarship_id);
  end if;

  v_action := case tg_op
    when 'INSERT' then 'student_file_created'
    when 'DELETE' then 'student_file_deleted'
    else null
  end;
  if v_action is null then
    return coalesce(new, old);
  end if;

  v_details := jsonb_build_object(
    'student_name', v_student_name,
    'kind', coalesce(new.kind, old.kind),
    'country_id', coalesce(new.country_id, old.country_id),
    'visa_type', coalesce(new.visa_type, old.visa_type),
    'scholarship_id', coalesce(new.scholarship_id, old.scholarship_id),
    'scholarship_name', v_scholarship_name
  );

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_actor,
    v_action,
    'student_files',
    coalesce(new.id, old.id),
    v_student_id,
    '{}'::jsonb,
    v_details
  );

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_log_student_files on public.student_files;
create trigger trg_log_student_files
  after insert or delete on public.student_files
  for each row execute function public.log_student_files_activity_event();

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
    'visa_scholarship_reported'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_action in ('university_import', 'university_merge') and not public.is_admin() then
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
