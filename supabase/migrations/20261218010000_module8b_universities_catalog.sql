-- Module 8B: University catalog, study fields, favourites, and outdated reports

-- 1. Study fields and source aliases
create table public.study_fields (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_fr text not null,
  name_en text not null,
  name_ar text not null,
  parent_id uuid references public.study_fields(id) on delete set null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.study_field_aliases (
  id uuid primary key default gen_random_uuid(),
  label text not null unique,
  study_field_id uuid not null references public.study_fields(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Universities / schools / application platforms
create table public.universities (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'university' check (kind in ('university', 'school', 'platform')),
  source_key text unique,
  name text not null,
  country_id uuid not null references public.countries(id) on delete restrict,
  city text,
  region text,
  website_url text,
  application_url text,
  contact_email text,
  phone text,
  accepts_tunisian boolean not null default true,
  how_to_apply text,
  language_requirement text,
  teaching_languages text[] not null default '{}',
  offers_doctorate boolean not null default false,
  doctorate_how_to_apply text,
  doctorate_language_requirement text,
  required_documents jsonb not null default '{}'::jsonb,
  source text,
  last_checked_at timestamptz,
  is_free boolean not null default true,
  default_fee_amount integer check (default_fee_amount is null or default_fee_amount >= 0),
  fee_currency text check (fee_currency is null or fee_currency ~ '^[A-Z]{3}$'),
  email_domains text[] not null default '{}',
  notes text,
  is_active boolean not null default true,
  search_text text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. University relationships, programs, favourites, and reports
create table public.university_levels (
  university_id uuid not null references public.universities(id) on delete cascade,
  level_id uuid not null references public.levels(id) on delete restrict,
  primary key (university_id, level_id)
);

create table public.university_study_fields (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id) on delete cascade,
  study_field_id uuid not null references public.study_fields(id) on delete restrict,
  source_label text,
  unique (university_id, study_field_id)
);

create table public.university_programs (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id) on delete cascade,
  name text not null,
  study_field_id uuid references public.study_fields(id) on delete set null,
  level_id uuid references public.levels(id) on delete set null,
  teaching_language text,
  is_free boolean not null default true,
  fee_amount integer check (fee_amount is null or fee_amount >= 0),
  fee_currency text check (fee_currency is null or fee_currency ~ '^[A-Z]{3}$'),
  url text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.university_document_types (
  university_id uuid not null references public.universities(id) on delete cascade,
  document_type_id uuid not null references public.document_types(id) on delete restrict,
  needs_translation boolean not null default false,
  primary key (university_id, document_type_id)
);

create table public.university_favourites (
  university_id uuid not null references public.universities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (university_id, user_id)
);

create table public.university_reports (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id) on delete cascade,
  reported_by uuid not null references public.profiles(id) on delete restrict,
  message text not null check (char_length(btrim(message)) > 0 and char_length(message) <= 1000),
  status text not null default 'open' check (status in ('open', 'fixed', 'dismissed')),
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Link students.desired_study_field_id prepared in Module 7
alter table public.students
  drop constraint if exists students_desired_study_field_fkey;

alter table public.students
  add constraint students_desired_study_field_fkey
  foreign key (desired_study_field_id) references public.study_fields(id) on delete set null;

-- 5. Indexes
create index idx_study_fields_active_order on public.study_fields (is_active, sort_order);
create index idx_study_field_aliases_field on public.study_field_aliases (study_field_id);
create index idx_students_desired_study_field on public.students (desired_study_field_id) where desired_study_field_id is not null;

create index idx_universities_country_active on public.universities (country_id, is_active);
create index idx_universities_kind on public.universities (kind);
create index idx_universities_doctorate on public.universities (offers_doctorate) where is_active = true;
create index idx_universities_city on public.universities (city) where city is not null;
create index idx_universities_region on public.universities (region) where region is not null;
create index idx_universities_teaching_langs on public.universities using gin (teaching_languages);
create index idx_universities_search_trgm on public.universities using gin (search_text extensions.gin_trgm_ops);

create index idx_univ_levels_level on public.university_levels (level_id, university_id);
create index idx_univ_fields_field on public.university_study_fields (study_field_id, university_id);
create index idx_univ_programs_univ on public.university_programs (university_id, is_active);
create index idx_univ_favourites_user on public.university_favourites (user_id, university_id);
create index idx_univ_reports_status on public.university_reports (status, created_at desc);

-- 6. updated_at triggers
create trigger set_study_fields_updated_at before update on public.study_fields for each row execute function public.set_updated_at();
create trigger set_study_field_aliases_updated_at before update on public.study_field_aliases for each row execute function public.set_updated_at();
create trigger set_universities_updated_at before update on public.universities for each row execute function public.set_updated_at();
create trigger set_university_programs_updated_at before update on public.university_programs for each row execute function public.set_updated_at();
create trigger set_university_reports_updated_at before update on public.university_reports for each row execute function public.set_updated_at();

-- 7. Guards & search_text normalization
create or replace function public.before_university_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not public.is_admin() then
    if new.is_active is distinct from old.is_active then
      raise exception 'Only admins can activate or deactivate universities';
    end if;
    if new.source_key is distinct from old.source_key then
      raise exception 'Only admins can modify university source_key';
    end if;
  end if;

  new.search_text := public.normalize_search_text(
    concat_ws(
      ' ',
      new.name,
      new.city,
      new.region,
      array_to_string(new.email_domains, ' ')
    )
  );
  return new;
end;
$$;

create trigger trg_before_university_write
  before insert or update on public.universities
  for each row execute function public.before_university_write();

create or replace function public.guard_university_program_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.is_active is distinct from old.is_active then
      raise exception 'Only admins can activate or deactivate programs';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_guard_university_program_update
  before update on public.university_programs
  for each row execute function public.guard_university_program_update();

-- 8. Admin-only university merge RPC
create or replace function public.merge_universities(
  p_source_id uuid,
  p_target_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_name text;
  v_target_name text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can merge universities';
  end if;

  if p_source_id = p_target_id then
    raise exception 'Source and target universities must differ';
  end if;

  select name into v_source_name from public.universities where id = p_source_id;
  select name into v_target_name from public.universities where id = p_target_id;
  if v_source_name is null or v_target_name is null then
    raise exception 'University not found';
  end if;

  insert into public.university_levels (university_id, level_id)
  select p_target_id, ul.level_id
  from public.university_levels ul
  where ul.university_id = p_source_id
  on conflict (university_id, level_id) do nothing;

  insert into public.university_study_fields (university_id, study_field_id, source_label)
  select p_target_id, uf.study_field_id, uf.source_label
  from public.university_study_fields uf
  where uf.university_id = p_source_id
  on conflict (university_id, study_field_id) do nothing;

  insert into public.university_document_types (university_id, document_type_id, needs_translation)
  select p_target_id, ud.document_type_id, ud.needs_translation
  from public.university_document_types ud
  where ud.university_id = p_source_id
  on conflict (university_id, document_type_id) do nothing;

  insert into public.university_favourites (university_id, user_id, created_at)
  select p_target_id, fv.user_id, fv.created_at
  from public.university_favourites fv
  where fv.university_id = p_source_id
  on conflict (university_id, user_id) do nothing;

  update public.university_programs
  set university_id = p_target_id, updated_at = now()
  where university_id = p_source_id;

  update public.university_reports
  set university_id = p_target_id, updated_at = now()
  where university_id = p_source_id;

  update public.universities
  set is_active = false,
      source_key = null,
      updated_at = now()
  where id = p_source_id;

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'university_merge',
    'universities',
    p_target_id,
    jsonb_build_object(
      'source_id', p_source_id,
      'source_name', v_source_name,
      'target_id', p_target_id,
      'target_name', v_target_name
    )
  );
end;
$$;

revoke all on function public.merge_universities(uuid, uuid) from public;
grant execute on function public.merge_universities(uuid, uuid) to authenticated;

-- 9. Extend log_activity() allow-list for catalog import
drop function if exists public.log_activity(text, text, uuid, jsonb, uuid);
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
    raise exception 'Unauthorized';
  end if;

  if p_action not in (
    'file_download',
    'file_view',
    'export',
    'sign_in',
    'sign_out',
    'password_changed',
    'password_reset',
    'university_import',
    'university_merge'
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

-- 10. Enable RLS & policies
alter table public.study_fields enable row level security;
alter table public.study_field_aliases enable row level security;
alter table public.universities enable row level security;
alter table public.university_levels enable row level security;
alter table public.university_study_fields enable row level security;
alter table public.university_programs enable row level security;
alter table public.university_document_types enable row level security;
alter table public.university_favourites enable row level security;
alter table public.university_reports enable row level security;

-- study_fields
create policy study_fields_select_staff on public.study_fields for select to authenticated using (public.is_active_staff());
create policy study_fields_insert_admin on public.study_fields for insert to authenticated with check (public.is_admin());
create policy study_fields_update_admin on public.study_fields for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy study_fields_delete_admin on public.study_fields for delete to authenticated using (public.is_admin());

-- study_field_aliases
create policy study_field_aliases_select_staff on public.study_field_aliases for select to authenticated using (public.is_active_staff());
create policy study_field_aliases_insert_admin on public.study_field_aliases for insert to authenticated with check (public.is_admin());
create policy study_field_aliases_update_admin on public.study_field_aliases for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy study_field_aliases_delete_admin on public.study_field_aliases for delete to authenticated using (public.is_admin());

-- universities
create policy universities_select_staff on public.universities for select to authenticated using (public.is_active_staff());
create policy universities_insert_staff on public.universities for insert to authenticated with check (public.is_active_staff() and (public.is_admin() or is_active = true));
create policy universities_update_staff on public.universities for update to authenticated using (public.is_active_staff()) with check (public.is_active_staff());
create policy universities_delete_admin on public.universities for delete to authenticated using (public.is_admin());

-- university_levels
create policy university_levels_select_staff on public.university_levels for select to authenticated using (public.is_active_staff());
create policy university_levels_insert_staff on public.university_levels for insert to authenticated with check (public.is_active_staff());
create policy university_levels_delete_staff on public.university_levels for delete to authenticated using (public.is_active_staff());

-- university_study_fields
create policy university_study_fields_select_staff on public.university_study_fields for select to authenticated using (public.is_active_staff());
create policy university_study_fields_insert_staff on public.university_study_fields for insert to authenticated with check (public.is_active_staff());
create policy university_study_fields_update_staff on public.university_study_fields for update to authenticated using (public.is_active_staff()) with check (public.is_active_staff());
create policy university_study_fields_delete_staff on public.university_study_fields for delete to authenticated using (public.is_active_staff());

-- university_programs
create policy university_programs_select_staff on public.university_programs for select to authenticated using (public.is_active_staff());
create policy university_programs_insert_staff on public.university_programs for insert to authenticated with check (public.is_active_staff() and (public.is_admin() or is_active = true));
create policy university_programs_update_staff on public.university_programs for update to authenticated using (public.is_active_staff()) with check (public.is_active_staff());
create policy university_programs_delete_admin on public.university_programs for delete to authenticated using (public.is_admin());

-- university_document_types
create policy university_document_types_select_staff on public.university_document_types for select to authenticated using (public.is_active_staff());
create policy university_document_types_insert_staff on public.university_document_types for insert to authenticated with check (public.is_active_staff());
create policy university_document_types_update_staff on public.university_document_types for update to authenticated using (public.is_active_staff()) with check (public.is_active_staff());
create policy university_document_types_delete_staff on public.university_document_types for delete to authenticated using (public.is_active_staff());

-- university_favourites (strictly private per user)
create policy university_favourites_select_own on public.university_favourites for select to authenticated using (public.is_active_staff() and user_id = (select auth.uid()));
create policy university_favourites_insert_own on public.university_favourites for insert to authenticated with check (public.is_active_staff() and user_id = (select auth.uid()));
create policy university_favourites_delete_own on public.university_favourites for delete to authenticated using (public.is_active_staff() and user_id = (select auth.uid()));

-- university_reports
create policy university_reports_select_authorized on public.university_reports for select to authenticated using (public.is_admin() or (public.is_active_staff() and reported_by = (select auth.uid())));
create policy university_reports_insert_staff on public.university_reports for insert to authenticated with check (public.is_active_staff() and reported_by = (select auth.uid()) and status = 'open');
create policy university_reports_update_admin on public.university_reports for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy university_reports_delete_admin on public.university_reports for delete to authenticated using (public.is_admin());

-- 11. Audit triggers for catalog & desired_study_field_id
create or replace function public.log_catalog_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_action text;
  v_details jsonb := '{}'::jsonb;
  v_changes jsonb := '{}'::jsonb;
begin
  if tg_table_name = 'universities' then
    v_details := jsonb_build_object('name', coalesce(new.name, old.name), 'country_id', coalesce(new.country_id, old.country_id), 'kind', coalesce(new.kind, old.kind));
    if tg_op = 'INSERT' then
      v_action := 'university_created';
    elsif tg_op = 'UPDATE' then
      if old.is_active is distinct from new.is_active then
        v_action := case when new.is_active then 'university_enabled' else 'university_disabled' end;
        v_changes := jsonb_build_object('is_active', jsonb_build_object('before', old.is_active, 'after', new.is_active));
      elsif (old.name, old.city, old.region, old.website_url, old.notes, old.how_to_apply, old.language_requirement, old.teaching_languages)
        is distinct from (new.name, new.city, new.region, new.website_url, new.notes, new.how_to_apply, new.language_requirement, new.teaching_languages) then
        v_action := 'university_updated';
      else
        return new;
      end if;
    else
      return coalesce(new, old);
    end if;
    insert into public.activity_log (actor_id, action, entity, entity_id, changes, details)
    values (v_actor, v_action, 'universities', coalesce(new.id, old.id), v_changes, v_details);

  elsif tg_table_name = 'university_reports' then
    v_action := case when tg_op = 'INSERT' then 'university_report_created' else 'university_report_updated' end;
    v_details := jsonb_build_object('university_id', coalesce(new.university_id, old.university_id), 'status', coalesce(new.status, old.status));
    insert into public.activity_log (actor_id, action, entity, entity_id, changes, details)
    values (v_actor, v_action, 'university_reports', coalesce(new.id, old.id), '{}'::jsonb, v_details);

  elsif tg_table_name = 'students' and tg_op = 'UPDATE' and old.desired_study_field_id is distinct from new.desired_study_field_id then
    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (
      v_actor,
      'student_updated',
      'students',
      new.id,
      new.id,
      jsonb_build_object('desired_study_field_id', jsonb_build_object('before', old.desired_study_field_id, 'after', new.desired_study_field_id)),
      jsonb_build_object('student_name', btrim(new.first_name || ' ' || new.last_name))
    );
  end if;

  return coalesce(new, old);
end;
$$;

create trigger trg_log_universities after insert or update on public.universities for each row execute function public.log_catalog_activity_event();
create trigger trg_log_university_reports after insert or update on public.university_reports for each row execute function public.log_catalog_activity_event();
create trigger trg_log_student_desired_field after update of desired_study_field_id on public.students for each row execute function public.log_catalog_activity_event();

