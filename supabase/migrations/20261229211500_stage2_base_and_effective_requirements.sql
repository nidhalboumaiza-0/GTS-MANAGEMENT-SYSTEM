-- Stage 2: Always-on agency base documents, canonical effective_requirements(),
-- updated Rule 8 open-file sync, list verification metadata, and per-student overrides.

-- 1. Agency-wide base_requirements (level_id NULL = every level)
create table public.base_requirements (
  id uuid primary key default gen_random_uuid(),
  document_type_id uuid not null references public.document_types(id) on delete restrict,
  level_id uuid references public.levels(id) on delete restrict,
  needs_translation boolean not null default false,
  note text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint base_requirements_type_level_unique unique nulls not distinct (document_type_id, level_id)
);

create index idx_base_requirements_doc_type on public.base_requirements (document_type_id);
create index idx_base_requirements_level on public.base_requirements (level_id);

create trigger set_base_requirements_updated_at
  before update on public.base_requirements
  for each row execute function public.set_updated_at();

alter table public.base_requirements enable row level security;

create policy base_requirements_select_active_staff
  on public.base_requirements for select
  to authenticated
  using ((select public.is_active_staff()));

create policy base_requirements_manage_admin
  on public.base_requirements for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select, insert, update, delete on table public.base_requirements to authenticated, service_role;
revoke all on table public.base_requirements from anon;

-- 2. Verification & human-edit tracking for document lists (base, country_level, visa, scholarship)
create table public.requirement_list_verifications (
  id uuid primary key default gen_random_uuid(),
  list_kind text not null check (list_kind in ('base', 'country_level', 'visa', 'scholarship')),
  country_id uuid references public.countries(id) on delete cascade,
  level_id uuid references public.levels(id) on delete cascade,
  visa_type_id uuid references public.visa_types(id) on delete cascade,
  scholarship_id uuid references public.scholarships(id) on delete cascade,
  verified_at timestamptz,
  verified_by uuid references public.profiles(id) on delete set null,
  edited_by_human boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint requirement_list_verifications_target_unique
    unique nulls not distinct (list_kind, country_id, level_id, visa_type_id, scholarship_id),
  constraint chk_rlv_target_shape check (
    (list_kind = 'base' and country_id is null and level_id is null and visa_type_id is null and scholarship_id is null)
    or (list_kind = 'country_level' and country_id is not null and level_id is not null and visa_type_id is null and scholarship_id is null)
    or (list_kind = 'visa' and visa_type_id is not null and country_id is null and level_id is null and scholarship_id is null)
    or (list_kind = 'scholarship' and scholarship_id is not null and country_id is null and level_id is null and visa_type_id is null)
  )
);

create index idx_rlv_country on public.requirement_list_verifications (country_id);
create index idx_rlv_level on public.requirement_list_verifications (level_id);
create index idx_rlv_visa_type on public.requirement_list_verifications (visa_type_id);
create index idx_rlv_scholarship on public.requirement_list_verifications (scholarship_id);
create index idx_rlv_verified_by on public.requirement_list_verifications (verified_by);

create trigger set_rlv_updated_at
  before update on public.requirement_list_verifications
  for each row execute function public.set_updated_at();

alter table public.requirement_list_verifications enable row level security;

create policy rlv_select_active_staff
  on public.requirement_list_verifications for select
  to authenticated
  using ((select public.is_active_staff()));

create policy rlv_manage_admin
  on public.requirement_list_verifications for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select, insert, update, delete on table public.requirement_list_verifications to authenticated, service_role;
revoke all on table public.requirement_list_verifications from anon;

-- 3. Extend requirements (note, sort_order) and student_documents (origin, manual_override, excluded_*)
alter table public.requirements
  add column if not exists note text,
  add column if not exists sort_order integer not null default 0;

alter table public.student_documents
  add column if not exists origin text not null default 'country_level'
    check (origin in ('base', 'country_level', 'visa', 'scholarship', 'university', 'manual')),
  add column if not exists manual_override boolean not null default false,
  add column if not exists excluded_at timestamptz,
  add column if not exists excluded_by uuid references public.profiles(id) on delete set null,
  add column if not exists excluded_reason text;

create index if not exists idx_student_documents_excluded_by
  on public.student_documents (excluded_by);

alter table public.student_documents
  drop constraint if exists chk_student_documents_exclusion_state;

alter table public.student_documents
  add constraint chk_student_documents_exclusion_state check (
    (excluded_at is null and excluded_by is null and excluded_reason is null)
    or (
      excluded_at is not null
      and excluded_reason is not null
      and char_length(btrim(excluded_reason)) between 1 and 500
    )
  );

-- 4. Seed starting base_requirements (Baccalaureate, ID card, Passport — unverified "À confirmer")
insert into public.base_requirements (document_type_id, level_id, needs_translation, sort_order)
select
  dt.id,
  null,
  false,
  case dt.code
    when 'baccalaureate' then 1
    when 'id_card' then 2
    when 'passport' then 3
    else 99
  end
from public.document_types dt
where dt.code in ('baccalaureate', 'id_card', 'passport')
on conflict (document_type_id, level_id) do nothing;

insert into public.requirement_list_verifications (list_kind, verified_at, verified_by, edited_by_human)
values ('base', null, null, false)
on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id) do nothing;

-- Backfill origin on existing student_documents rows before running effective sync
update public.student_documents sd
set origin = case
  when sf.kind = 'visa' then 'visa'
  when sf.kind = 'scholarship' then 'scholarship'
  when sd.year_label is not null then 'manual'
  when exists (
    select 1 from public.base_requirements br
    where br.document_type_id = sd.document_type_id
      and (br.level_id is null or br.level_id = s.level_id)
  ) then 'base'
  else 'country_level'
end,
manual_override = case
  when sd.year_label is not null then true
  else sd.manual_override
end
from public.student_files sf
join public.students s on s.id = sf.student_id
where sf.id = sd.student_file_id;

-- 5. Canonical single source of truth: public.effective_requirements(country_id, level_id)
create or replace function public.effective_requirements(
  p_country_id uuid,
  p_level_id uuid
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
  with guard as (
    select (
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
    from public.base_requirements br
    where br.level_id is null
  ),
  base_level as (
    select br.document_type_id, br.needs_translation, br.note, br.sort_order
    from public.base_requirements br
    where p_level_id is not null and br.level_id = p_level_id
  ),
  country_level as (
    select r.document_type_id, r.needs_translation, r.note, r.sort_order
    from public.requirements r
    where p_country_id is not null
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
    coalesce(
      nullif(btrim(cl.note), ''),
      nullif(btrim(bl.note), ''),
      nullif(btrim(bg.note), '')
    ) as note,
    case
      when bg.document_type_id is not null or bl.document_type_id is not null then 'base'
      else 'country_level'
    end as origin,
    coalesce(bg.sort_order, bl.sort_order, 100 + coalesce(cl.sort_order, 0), 100 + dt.sort_order) as sort_order,
    dt.one_per_year,
    dt.is_sensitive
  from all_type_ids ids
  join public.document_types dt on dt.id = ids.document_type_id
  left join base_global bg on bg.document_type_id = dt.id
  left join base_level bl on bl.document_type_id = dt.id
  left join country_level cl on cl.document_type_id = dt.id
  cross join guard g
  where g.allowed
    and dt.is_active = true
  order by
    case when bg.document_type_id is not null or bl.document_type_id is not null then 0 else 1 end,
    coalesce(bg.sort_order, bl.sort_order, cl.sort_order, dt.sort_order),
    dt.sort_order,
    dt.name_en;
$$;

revoke all on function public.effective_requirements(uuid, uuid) from public, anon;
grant execute on function public.effective_requirements(uuid, uuid) to authenticated, service_role;

-- 6. Update recompute_student_file_status so excluded rows never block file completion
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
    count(*) filter (where sd.is_required and sd.excluded_at is null),
    count(*) filter (where sd.is_required and sd.excluded_at is null and sd.status <> 'validated')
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

-- 7. Single canonical sync helper for one application student_file using effective_requirements()
create or replace function public.sync_application_file_to_effective(
  p_student_file_id uuid,
  p_student_id uuid,
  p_country_id uuid,
  p_level_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.internal_effective_req', 'on', true);

  -- Insert missing effective requirements or update non-overridden rows
  insert into public.student_documents (
    student_id,
    student_file_id,
    document_type_id,
    year_label,
    is_required,
    needs_translation,
    status,
    note,
    origin
  )
  select
    p_student_id,
    p_student_file_id,
    eff.document_type_id,
    null,
    true,
    eff.needs_translation,
    'missing',
    eff.note,
    eff.origin
  from public.effective_requirements(p_country_id, p_level_id) eff
  on conflict (student_file_id, document_type_id, year_label) do update
    set is_required = case
          when public.student_documents.manual_override
               or public.student_documents.excluded_at is not null
               or public.student_documents.origin = 'manual'
            then public.student_documents.is_required
          else true
        end,
        needs_translation = case
          when public.student_documents.manual_override
               or public.student_documents.excluded_at is not null
               or public.student_documents.origin = 'manual'
            then public.student_documents.needs_translation
          else excluded.needs_translation
        end,
        origin = case
          when public.student_documents.origin = 'manual'
            then 'manual'
          else excluded.origin
        end,
        note = coalesce(public.student_documents.note, excluded.note),
        updated_at = now();

  -- Updated Rule 8: removed from list + still missing + 0 files + not manual -> DELETE
  delete from public.student_documents sd
  where sd.student_file_id = p_student_file_id
    and sd.year_label is null
    and sd.origin in ('base', 'country_level')
    and sd.manual_override = false
    and sd.excluded_at is null
    and sd.status = 'missing'
    and not exists (
      select 1 from public.document_files df
      where df.student_document_id = sd.id
    )
    and not exists (
      select 1 from public.effective_requirements(p_country_id, p_level_id) eff
      where eff.document_type_id = sd.document_type_id
    );

  -- Updated Rule 8: removed from list + has files or non-missing status -> keep optional ("Plus demandé")
  update public.student_documents sd
  set is_required = false,
      updated_at = now()
  where sd.student_file_id = p_student_file_id
    and sd.year_label is null
    and sd.origin in ('base', 'country_level')
    and sd.manual_override = false
    and sd.excluded_at is null
    and sd.is_required = true
    and not exists (
      select 1 from public.effective_requirements(p_country_id, p_level_id) eff
      where eff.document_type_id = sd.document_type_id
    );

  perform set_config('app.internal_effective_req', 'off', true);
  perform public.recompute_student_file_status(p_student_file_id);
end;
$$;

revoke all on function public.sync_application_file_to_effective(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.sync_application_file_to_effective(uuid, uuid, uuid, uuid) to service_role;

-- 8. Wire student insert/update and requirements/base_requirements triggers to sync_application_file_to_effective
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
      student_id, kind, country_id, status, created_by
    )
    values (
      new.id, 'application', new.country_id, 'open', new.created_by
    )
    on conflict (student_id) where kind = 'application' do update
      set country_id = excluded.country_id,
          updated_at = now()
    returning id into v_app_file_id;

    perform public.sync_application_file_to_effective(v_app_file_id, new.id, new.country_id, new.level_id);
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

    perform public.sync_application_file_to_effective(v_app_file_id, new.id, new.country_id, new.level_id);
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
  v_country_id uuid := coalesce(new.country_id, old.country_id);
  v_level_id uuid := coalesce(new.level_id, old.level_id);
  rec record;
begin
  for rec in
    select sf.id as file_id, s.id as student_id
    from public.students s
    join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
    where s.country_id = v_country_id
      and s.level_id = v_level_id
      and s.status = 'open'
      and sf.status = 'open'
  loop
    perform public.sync_application_file_to_effective(rec.file_id, rec.student_id, v_country_id, v_level_id);
  end loop;
  return coalesce(new, old);
end;
$$;

create or replace function public.sync_open_files_on_base_requirement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_level_id uuid := coalesce(new.level_id, old.level_id);
  rec record;
begin
  for rec in
    select sf.id as file_id, s.id as student_id, s.country_id, s.level_id
    from public.students s
    join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
    where s.status = 'open'
      and sf.status = 'open'
      and (v_level_id is null or s.level_id = v_level_id)
  loop
    perform public.sync_application_file_to_effective(rec.file_id, rec.student_id, rec.country_id, rec.level_id);
  end loop;
  return coalesce(new, old);
end;
$$;

revoke all on function public.sync_open_files_on_base_requirement_change() from public, anon, authenticated;
grant execute on function public.sync_open_files_on_base_requirement_change() to service_role;

drop trigger if exists trg_sync_open_files_on_base_requirement_change on public.base_requirements;
create trigger trg_sync_open_files_on_base_requirement_change
  after insert or update or delete on public.base_requirements
  for each row execute function public.sync_open_files_on_base_requirement_change();

-- Also set origin accurately in create_visa_student_file, create_scholarship_student_file, add_yearly_student_document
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
    student_id, kind, country_id, visa_type_id, visa_type, status, created_by
  )
  values (
    p_student_id, 'visa', v_visa.country_id, v_visa.id, v_visa.visa_type, 'open', v_uid
  )
  returning id into v_file_id;

  v_docs_source_id := coalesce(v_visa.docs_source_visa_type_id, v_visa.id);

  insert into public.student_documents (
    student_id, student_file_id, document_type_id, year_label,
    is_required, needs_translation, status, note, origin
  )
  select
    p_student_id, v_file_id, vr.document_type_id, null,
    true, vr.needs_translation, 'missing', vr.notes, 'visa'
  from public.visa_requirements vr
  join public.document_types dt on dt.id = vr.document_type_id
  where vr.visa_type_id = v_docs_source_id
    and dt.is_active = true
  on conflict (student_file_id, document_type_id, year_label) do nothing;

  perform public.recompute_student_file_status(v_file_id);
  return v_file_id;
end;
$$;

revoke all on function public.create_visa_student_file(uuid, uuid) from public, anon;
grant execute on function public.create_visa_student_file(uuid, uuid) to authenticated, service_role;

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

  select s.country_id into v_student_country_id
  from public.students s
  where s.id = p_student_id;

  insert into public.student_files (
    student_id, kind, country_id, scholarship_id, status, created_by
  )
  values (
    p_student_id, 'scholarship', coalesce(v_sch.country_id, v_student_country_id), v_sch.id, 'open', v_uid
  )
  returning id into v_file_id;

  insert into public.student_documents (
    student_id, student_file_id, document_type_id, year_label,
    is_required, needs_translation, status, note, origin
  )
  select
    p_student_id, v_file_id, sr.document_type_id, null,
    true, sr.needs_translation, 'missing', sr.notes, 'scholarship'
  from public.scholarship_requirements sr
  join public.document_types dt on dt.id = sr.document_type_id
  where sr.scholarship_id = v_sch.id
    and dt.is_active = true
  on conflict (student_file_id, document_type_id, year_label) do nothing;

  perform public.recompute_student_file_status(v_file_id);
  return v_file_id;
end;
$$;

revoke all on function public.create_scholarship_student_file(uuid, uuid) from public, anon;
grant execute on function public.create_scholarship_student_file(uuid, uuid) to authenticated, service_role;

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
    status,
    origin,
    manual_override
  )
  values (
    v_file.student_id,
    p_student_file_id,
    p_document_type_id,
    v_year,
    false,
    v_needs_trans,
    'missing',
    'manual',
    true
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

revoke all on function public.add_yearly_student_document(uuid, uuid, text) from public, anon;
grant execute on function public.add_yearly_student_document(uuid, uuid, text) to authenticated, service_role;

-- 9. Audit trigger support for base_requirements + extended student_documents changes
create or replace function public.log_base_requirement_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_changes jsonb := '{}'::jsonb;
begin
  if coalesce(current_setting('app.bulk_requirement_copy', true), '') = 'on' then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE' then
    if old.needs_translation is distinct from new.needs_translation then
      v_changes := v_changes || jsonb_build_object('needs_translation', jsonb_build_object('before', old.needs_translation, 'after', new.needs_translation));
    end if;
    if old.note is distinct from new.note then
      v_changes := v_changes || jsonb_build_object('note', jsonb_build_object('before', old.note, 'after', new.note));
    end if;
    if old.sort_order is distinct from new.sort_order then
      v_changes := v_changes || jsonb_build_object('sort_order', jsonb_build_object('before', old.sort_order, 'after', new.sort_order));
    end if;
    if v_changes = '{}'::jsonb then
      return new;
    end if;
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_actor,
    'base_requirement_' || lower(tg_op),
    'base_requirements',
    coalesce(new.id, old.id),
    null,
    v_changes,
    jsonb_build_object(
      'document_type_id', coalesce(new.document_type_id, old.document_type_id),
      'level_id', coalesce(new.level_id, old.level_id),
      'needs_translation', coalesce(new.needs_translation, old.needs_translation)
    )
  );
  return coalesce(new, old);
end;
$$;

revoke all on function public.log_base_requirement_activity() from public, anon, authenticated;
grant execute on function public.log_base_requirement_activity() to service_role;

drop trigger if exists trg_audit_base_requirements on public.base_requirements;
create trigger trg_audit_base_requirements
  after insert or update or delete on public.base_requirements
  for each row execute function public.log_base_requirement_activity();

-- 10. Database guard: a student_documents row with files can NEVER be deleted individually
create or replace function public.prevent_deleting_student_document_with_files()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Allow parent student / secondary student_file ON DELETE CASCADE (parent student_file is already removed)
  if exists (select 1 from public.student_files sf where sf.id = old.student_file_id)
     and exists (select 1 from public.document_files df where df.student_document_id = old.id) then
    raise exception 'Cannot delete a student document line that has files';
  end if;
  return old;
end;
$$;

revoke all on function public.prevent_deleting_student_document_with_files() from public, anon, authenticated;
grant execute on function public.prevent_deleting_student_document_with_files() to service_role;

drop trigger if exists trg_prevent_deleting_student_doc_with_files on public.student_documents;
create trigger trg_prevent_deleting_student_doc_with_files
  before delete on public.student_documents
  for each row execute function public.prevent_deleting_student_document_with_files();

drop policy if exists student_documents_delete_authorized on public.student_documents;
create policy student_documents_delete_authorized
  on public.student_documents for delete
  to authenticated
  using (
    (
      (select public.is_admin())
      or (public.can_edit_student(student_id) and not is_required)
    )
    and not exists (
      select 1 from public.document_files df
      where df.student_document_id = student_documents.id
    )
  );

-- 11. Per-student manual adjustment RPCs (all enforced + audited in the database)
create or replace function public.add_manual_student_document(
  p_student_file_id uuid,
  p_document_type_id uuid,
  p_is_required boolean default true,
  p_needs_translation boolean default false,
  p_note text default null,
  p_year_label text default null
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
  v_clean_year text := nullif(btrim(coalesce(p_year_label, '')), '');
  v_clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_doc_id uuid;
begin
  select sf.id, sf.student_id, sf.kind, sf.status
  into v_file
  from public.student_files sf
  where sf.id = p_student_file_id;

  if not found then
    raise exception 'Student file not found';
  end if;

  if v_uid is null or not public.can_edit_student(v_file.student_id) then
    raise exception 'Forbidden';
  end if;

  select dt.id, dt.code, dt.name_fr, dt.name_en, dt.name_ar, dt.one_per_year
  into v_dt
  from public.document_types dt
  where dt.id = p_document_type_id and dt.is_active = true;

  if not found then
    raise exception 'Document type not found';
  end if;

  if v_clean_year is not null and not v_dt.one_per_year then
    raise exception 'year_label is only allowed on one_per_year document types';
  end if;

  insert into public.student_documents (
    student_id,
    student_file_id,
    document_type_id,
    year_label,
    is_required,
    needs_translation,
    status,
    note,
    origin,
    manual_override
  )
  values (
    v_file.student_id,
    v_file.id,
    v_dt.id,
    v_clean_year,
    coalesce(p_is_required, true),
    coalesce(p_needs_translation, false),
    'missing',
    v_clean_note,
    'manual',
    true
  )
  on conflict (student_file_id, document_type_id, year_label) do update
    set is_required = coalesce(p_is_required, true),
        needs_translation = coalesce(p_needs_translation, false),
        note = coalesce(v_clean_note, public.student_documents.note),
        excluded_at = null,
        excluded_by = null,
        excluded_reason = null,
        manual_override = true,
        updated_at = now()
  returning id into v_doc_id;

  perform public.recompute_student_file_status(v_file.id);

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    'student_document_added',
    'student_documents',
    v_doc_id,
    v_file.student_id,
    jsonb_build_object(
      'is_required', jsonb_build_object('before', null, 'after', coalesce(p_is_required, true)),
      'needs_translation', jsonb_build_object('before', null, 'after', coalesce(p_needs_translation, false))
    ),
    jsonb_build_object(
      'student_file_id', v_file.id,
      'file_kind', v_file.kind,
      'document_type_id', v_dt.id,
      'document_code', v_dt.code,
      'document_name_fr', v_dt.name_fr,
      'document_name_en', v_dt.name_en,
      'document_name_ar', v_dt.name_ar,
      'year_label', v_clean_year,
      'note', v_clean_note
    )
  );

  return v_doc_id;
end;
$$;

revoke all on function public.add_manual_student_document(uuid, uuid, boolean, boolean, text, text) from public, anon;
grant execute on function public.add_manual_student_document(uuid, uuid, boolean, boolean, text, text) to authenticated, service_role;

create or replace function public.update_student_document_settings(
  p_student_document_id uuid,
  p_is_required boolean,
  p_needs_translation boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_doc record;
  v_dt record;
  v_clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_next_status public.document_status;
  v_has_translation boolean;
  v_changes jsonb := '{}'::jsonb;
begin
  select sd.*
  into v_doc
  from public.student_documents sd
  where sd.id = p_student_document_id;

  if not found then
    raise exception 'Student document not found';
  end if;

  if v_uid is null or not public.can_edit_student(v_doc.student_id) then
    raise exception 'Forbidden';
  end if;

  select dt.code, dt.name_fr, dt.name_en, dt.name_ar
  into v_dt
  from public.document_types dt
  where dt.id = v_doc.document_type_id;

  v_next_status := v_doc.status;
  if p_needs_translation and not v_doc.needs_translation and v_doc.status = 'validated' then
    select exists (
      select 1 from public.document_files df
      where df.student_document_id = v_doc.id and df.kind = 'translation'
    ) into v_has_translation;
    if not v_has_translation then
      v_next_status := 'to_translate';
    end if;
  end if;

  if v_doc.is_required is distinct from p_is_required then
    v_changes := v_changes || jsonb_build_object('is_required', jsonb_build_object('before', v_doc.is_required, 'after', p_is_required));
  end if;
  if v_doc.needs_translation is distinct from p_needs_translation then
    v_changes := v_changes || jsonb_build_object('needs_translation', jsonb_build_object('before', v_doc.needs_translation, 'after', p_needs_translation));
  end if;
  if v_doc.note is distinct from v_clean_note then
    v_changes := v_changes || jsonb_build_object('note', jsonb_build_object('before', v_doc.note, 'after', v_clean_note));
  end if;

  update public.student_documents
  set is_required = p_is_required,
      needs_translation = p_needs_translation,
      note = v_clean_note,
      status = v_next_status,
      manual_override = true,
      updated_at = now()
  where id = v_doc.id;

  -- Note changed alone does not trigger student_documents UPDATE audit trigger, so log it explicitly
  if v_doc.note is distinct from v_clean_note
     and v_doc.is_required is not distinct from p_is_required
     and v_doc.needs_translation is not distinct from p_needs_translation then
    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (
      v_uid,
      'document_updated',
      'student_documents',
      v_doc.id,
      v_doc.student_id,
      v_changes,
      jsonb_build_object(
        'student_id', v_doc.student_id,
        'document_type_id', v_doc.document_type_id,
        'document_code', v_dt.code,
        'document_name_fr', v_dt.name_fr,
        'document_name_en', v_dt.name_en,
        'document_name_ar', v_dt.name_ar
      )
    );
  end if;

  perform public.recompute_student_file_status(v_doc.student_file_id);
end;
$$;

revoke all on function public.update_student_document_settings(uuid, boolean, boolean, text) from public, anon;
grant execute on function public.update_student_document_settings(uuid, boolean, boolean, text) to authenticated, service_role;

create or replace function public.set_student_document_excluded(
  p_student_document_id uuid,
  p_excluded boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_doc record;
  v_dt record;
  v_clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select sd.*
  into v_doc
  from public.student_documents sd
  where sd.id = p_student_document_id;

  if not found then
    raise exception 'Student document not found';
  end if;

  if v_uid is null or not public.can_edit_student(v_doc.student_id) then
    raise exception 'Forbidden';
  end if;

  if p_excluded and (v_clean_reason is null or char_length(v_clean_reason) > 500) then
    raise exception 'Exclusion reason is required';
  end if;

  select dt.code, dt.name_fr, dt.name_en, dt.name_ar
  into v_dt
  from public.document_types dt
  where dt.id = v_doc.document_type_id;

  if p_excluded then
    update public.student_documents
    set excluded_at = now(),
        excluded_by = v_uid,
        excluded_reason = v_clean_reason,
        manual_override = true,
        updated_at = now()
    where id = v_doc.id;

    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (
      v_uid,
      'student_document_excluded',
      'student_documents',
      v_doc.id,
      v_doc.student_id,
      jsonb_build_object(
        'excluded', jsonb_build_object('before', false, 'after', true),
        'excluded_reason', jsonb_build_object('before', v_doc.excluded_reason, 'after', v_clean_reason)
      ),
      jsonb_build_object(
        'student_id', v_doc.student_id,
        'document_type_id', v_doc.document_type_id,
        'document_code', v_dt.code,
        'document_name_fr', v_dt.name_fr,
        'document_name_en', v_dt.name_en,
        'document_name_ar', v_dt.name_ar,
        'reason', v_clean_reason
      )
    );
  else
    update public.student_documents
    set excluded_at = null,
        excluded_by = null,
        excluded_reason = null,
        manual_override = true,
        updated_at = now()
    where id = v_doc.id;

    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (
      v_uid,
      'student_document_restored',
      'student_documents',
      v_doc.id,
      v_doc.student_id,
      jsonb_build_object(
        'excluded', jsonb_build_object('before', true, 'after', false)
      ),
      jsonb_build_object(
        'student_id', v_doc.student_id,
        'document_type_id', v_doc.document_type_id,
        'document_code', v_dt.code,
        'document_name_fr', v_dt.name_fr,
        'document_name_en', v_dt.name_en,
        'document_name_ar', v_dt.name_ar
      )
    );
  end if;

  perform public.recompute_student_file_status(v_doc.student_file_id);
end;
$$;

revoke all on function public.set_student_document_excluded(uuid, boolean, text) from public, anon;
grant execute on function public.set_student_document_excluded(uuid, boolean, text) to authenticated, service_role;

create or replace function public.delete_manual_student_document(
  p_student_document_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_doc record;
  v_dt record;
begin
  select sd.*
  into v_doc
  from public.student_documents sd
  where sd.id = p_student_document_id;

  if not found then
    raise exception 'Student document not found';
  end if;

  if v_uid is null or not public.can_edit_student(v_doc.student_id) then
    raise exception 'Forbidden';
  end if;

  if v_doc.origin <> 'manual' and v_doc.is_required then
    raise exception 'Required list document cannot be deleted; mark it not asked instead';
  end if;

  if exists (select 1 from public.document_files df where df.student_document_id = v_doc.id) then
    raise exception 'Cannot delete a student document line that has files';
  end if;

  select dt.code, dt.name_fr, dt.name_en, dt.name_ar
  into v_dt
  from public.document_types dt
  where dt.id = v_doc.document_type_id;

  delete from public.student_documents where id = v_doc.id;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    'student_document_removed',
    'student_documents',
    v_doc.id,
    v_doc.student_id,
    '{}'::jsonb,
    jsonb_build_object(
      'student_id', v_doc.student_id,
      'document_type_id', v_doc.document_type_id,
      'document_code', v_dt.code,
      'document_name_fr', v_dt.name_fr,
      'document_name_en', v_dt.name_en,
      'document_name_ar', v_dt.name_ar,
      'year_label', v_doc.year_label
    )
  );
end;
$$;

revoke all on function public.delete_manual_student_document(uuid) from public, anon;
grant execute on function public.delete_manual_student_document(uuid) to authenticated, service_role;

create or replace function public.create_inline_document_type(
  p_name_fr text,
  p_name_en text,
  p_name_ar text,
  p_one_per_year boolean default false,
  p_is_sensitive boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fr text := btrim(coalesce(p_name_fr, ''));
  v_en text := btrim(coalesce(p_name_en, ''));
  v_ar text := btrim(coalesce(p_name_ar, ''));
  v_base_slug text;
  v_code text;
  v_suffix integer := 1;
  v_max_sort integer;
  v_id uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'Forbidden';
  end if;

  if v_fr = '' or v_en = '' or v_ar = '' then
    raise exception 'All 3 language names are required';
  end if;

  v_base_slug := lower(regexp_replace(extensions.unaccent(v_en), '[^a-zA-Z0-9]+', '_', 'g'));
  v_base_slug := btrim(v_base_slug, '_');
  if v_base_slug = '' then
    v_base_slug := 'custom_doc';
  end if;
  v_code := left(v_base_slug, 48);

  while exists (select 1 from public.document_types dt where dt.code = v_code) loop
    v_suffix := v_suffix + 1;
    v_code := left(v_base_slug, 42) || '_' || v_suffix::text;
  end loop;

  select coalesce(max(sort_order), 0) + 1 into v_max_sort from public.document_types;

  insert into public.document_types (
    code, name_fr, name_en, name_ar, is_active, sort_order, one_per_year, is_sensitive
  )
  values (
    v_code, v_fr, v_en, v_ar, true, v_max_sort, coalesce(p_one_per_year, false), coalesce(p_is_sensitive, false)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_inline_document_type(text, text, text, boolean, boolean) from public, anon;
grant execute on function public.create_inline_document_type(text, text, text, boolean, boolean) to authenticated, service_role;

-- 11b. Keep search_students and _dashboard_core_payload aligned so excluded documents never count as missing
create or replace function public.search_students(
  p_tab text default 'all',
  p_country_id uuid default null,
  p_year integer default null,
  p_month integer default null,
  p_level_id uuid default null,
  p_status public.student_file_status default null,
  p_assigned_to uuid default null,
  p_university_id uuid default null,
  p_field_id uuid default null,
  p_app_status text default null,
  p_owed_only boolean default false,
  p_has_visa boolean default null,
  p_visa_status public.student_file_status default null,
  p_has_scholarship boolean default null,
  p_q text default null,
  p_page integer default 1,
  p_page_size integer default 25,
  p_scholarship_id uuid default null,
  p_missing_docs boolean default false,
  p_passport_expiring boolean default false,
  p_owed_days integer default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_staff boolean := public.is_active_staff();
  v_norm_q text := public.normalize_search_text(p_q);
  v_digits_q text := public.extract_phone_digits(p_q);
  v_is_phone_query boolean := length(public.extract_phone_digits(p_q)) >= 3
    and coalesce(p_q, '') !~ '[[:alpha:]]';
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_warn_cutoff date := (v_today + make_interval(months => public.get_passport_warning_months()))::date;
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := greatest(1, least(100, coalesce(p_page_size, 25)));
  v_offset integer := (v_page - 1) * v_page_size;
  v_tokens text[] := case
    when v_norm_q = '' then array[]::text[]
    else array_remove(regexp_split_to_array(v_norm_q, '\s+'), '')
  end;
  v_total_count integer := 0;
  v_month_counts jsonb := '[]'::jsonb;
  v_items jsonb := '[]'::jsonb;
begin
  if not v_is_staff then
    return jsonb_build_object('total_count', 0, 'month_counts', '[]'::jsonb, 'items', '[]'::jsonb);
  end if;

  with filtered as (
    select
      s.id,
      s.first_name,
      s.last_name,
      s.name_ar,
      s.country_id,
      s.level_id,
      s.desired_study_field_id,
      s.assigned_to,
      s.registered_on,
      s.status,
      s.passport_expiry,
      public.mask_sensitive_text(s.passport_number) as masked_passport,
      s.photo_path,
      s.created_at
    from public.students s
    where (p_tab <> 'mine' or s.assigned_to = v_uid)
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_year is null or extract(year from s.registered_on)::integer = p_year)
      and (p_month is null or extract(month from s.registered_on)::integer = p_month)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_status is null or s.status = p_status)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
      and (p_field_id is null or s.desired_study_field_id = p_field_id)
      and (
        not coalesce(p_passport_expiring, false)
        or (s.passport_expiry is not null and s.passport_expiry <= v_warn_cutoff)
      )
      and (
        (p_university_id is null and p_app_status is null)
        or exists (
          select 1 from public.applications a
          where a.student_id = s.id
            and (p_university_id is null or a.university_id = p_university_id)
            and (p_app_status is null or a.status = p_app_status)
        )
      )
      and (
        (not coalesce(p_owed_only, false) and p_owed_days is null)
        or exists (
          select 1
          from (
            select af.currency, coalesce(sum(af.amount), 0) as paid
            from public.application_fees af
            where af.student_id = s.id
            group by af.currency
          ) fees
          left join (
            select sp.currency, coalesce(sum(sp.amount), 0) as recv
            from public.student_payments sp
            where sp.student_id = s.id
            group by sp.currency
          ) pays on pays.currency = fees.currency
          where fees.paid > coalesce(pays.recv, 0)
            and (
              p_owed_days is null
              or exists (
                select 1 from public.application_fees af2
                where af2.student_id = s.id
                  and af2.currency = fees.currency
                  and af2.paid_on <= (v_today - make_interval(days => p_owed_days))::date
              )
            )
        )
      )
      and (
        case
          when p_has_visa is true or p_visa_status is not null then exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'visa'
              and (p_visa_status is null or sf.status = p_visa_status)
          )
          when p_has_visa is false and p_visa_status is null then not exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'visa'
          )
          else true
        end
      )
      and (
        case
          when p_has_scholarship is true or p_scholarship_id is not null then exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'scholarship'
              and (p_scholarship_id is null or sf.scholarship_id = p_scholarship_id)
          )
          when p_has_scholarship is false then not exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'scholarship'
          )
          else true
        end
      )
      and (
        not coalesce(p_missing_docs, false)
        or exists (
          select 1
          from public.student_files sf
          join public.student_documents sd on sd.student_file_id = sf.id
          where sf.student_id = s.id
            and sf.status = 'open'
            and sd.is_required = true
            and sd.excluded_at is null
            and sd.status in ('missing', 'rejected')
        )
      )
      and (
        v_norm_q = ''
        or (
          not exists (
            select 1 from unnest(v_tokens) as tok
            where s.search_text not like '%' || tok || '%'
          )
          or (v_is_phone_query and public.extract_phone_digits(s.phone) like '%' || v_digits_q || '%')
        )
      )
  ),
  month_agg as (
    select to_char(f.registered_on, 'YYYY-MM') as month_key, count(*)::integer as month_count
    from filtered f
    group by 1
  ),
  paged as (
    select f.*
    from filtered f
    order by f.registered_on desc, f.created_at desc, f.id desc
    limit v_page_size offset v_offset
  ),
  paged_with_docs as (
    select
      p.*,
      coalesce(dp.required_count, 0)::integer as doc_required_count,
      coalesce(dp.validated_count, 0)::integer as doc_validated_count
    from paged p
    left join lateral (
      select
        count(*) filter (where sd.is_required and sd.excluded_at is null) as required_count,
        count(*) filter (where sd.is_required and sd.excluded_at is null and sd.status = 'validated') as validated_count
      from public.student_files sf
      join public.student_documents sd on sd.student_file_id = sf.id
      where sf.student_id = p.id
        and sf.kind = 'application'
    ) dp on true
  )
  select
    coalesce((select sum(ma.month_count)::integer from month_agg ma), 0),
    coalesce(
      (select jsonb_agg(jsonb_build_object('month', ma.month_key, 'count', ma.month_count) order by ma.month_key desc) from month_agg ma),
      '[]'::jsonb
    ),
    coalesce(
      (select jsonb_agg(to_jsonb(pwd) order by pwd.registered_on desc, pwd.created_at desc, pwd.id desc) from paged_with_docs pwd),
      '[]'::jsonb
    )
  into v_total_count, v_month_counts, v_items;

  return jsonb_build_object(
    'total_count', v_total_count,
    'month_counts', v_month_counts,
    'items', v_items
  );
end;
$$;

revoke all on function public.search_students(text, uuid, integer, integer, uuid, public.student_file_status, uuid, uuid, uuid, text, boolean, boolean, public.student_file_status, boolean, text, integer, integer, uuid, boolean, boolean, integer) from public, anon;
grant execute on function public.search_students(text, uuid, integer, integer, uuid, public.student_file_status, uuid, uuid, uuid, text, boolean, boolean, public.student_file_status, boolean, text, integer, integer, uuid, boolean, boolean, integer) to authenticated, service_role;

create or replace function public._dashboard_core_payload(p_only_uid uuid default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_curr_month date := date_trunc('month', (now() at time zone 'Africa/Tunis')::date)::date;
  v_prev_month date := (date_trunc('month', (now() at time zone 'Africa/Tunis')::date) - interval '1 month')::date;
  v_warn_months integer := public.get_passport_warning_months();
  v_totals jsonb;
  v_kpi jsonb;
  v_by_month jsonb := '[]'::jsonb;
  v_owed_by_currency jsonb := '[]'::jsonb;
  v_missing_docs_count integer := 0;
  v_missing_only_count integer := 0;
  v_rejected_docs_count integer := 0;
  v_missing_docs jsonb := '[]'::jsonb;
  v_expiring_count integer := 0;
  v_expiring jsonb := '[]'::jsonb;
  v_unready_visas_count integer := 0;
  v_unready_visas jsonb := '[]'::jsonb;
  v_overdue_count integer := 0;
  v_overdue jsonb := '[]'::jsonb;
  v_total_prev integer := 0;
  v_completed_this_month integer := 0;
  v_completed_prev_month integer := 0;
  v_reg_spark integer[];
  v_comp_spark integer[];
begin
  if not (select public.is_active_staff()) and coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Forbidden';
  end if;

  select jsonb_build_object(
    'total', count(*)::integer,
    'open', count(*) filter (where s.status = 'open')::integer,
    'completed', count(*) filter (where s.status = 'completed')::integer,
    'archived', count(*) filter (where s.status = 'archived')::integer
  ),
  count(*) filter (where s.registered_on < v_curr_month)::integer,
  count(*) filter (
    where s.status = 'completed'
      and ((s.updated_at at time zone 'Africa/Tunis')::date >= v_curr_month)
  )::integer,
  count(*) filter (
    where s.status = 'completed'
      and ((s.updated_at at time zone 'Africa/Tunis')::date >= v_prev_month)
      and ((s.updated_at at time zone 'Africa/Tunis')::date < v_curr_month)
  )::integer
  into v_totals, v_total_prev, v_completed_this_month, v_completed_prev_month
  from public.students s
  where p_only_uid is null or s.assigned_to = p_only_uid;

  select
    coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.m, 'YYYY-MM'), 'count', coalesce(cnt.c, 0)) order by m.m asc), '[]'::jsonb),
    coalesce(array_agg(coalesce(cnt.c, 0) order by m.m asc), array[]::integer[])
  into v_by_month, v_reg_spark
  from generate_series(v_curr_month - interval '4 months', v_curr_month, interval '1 month') as m(m)
  left join (
    select date_trunc('month', s.registered_on)::date as month_d, count(*)::integer as c
    from public.students s
    where (p_only_uid is null or s.assigned_to = p_only_uid)
      and s.registered_on >= (v_curr_month - interval '4 months')::date
    group by 1
  ) cnt on cnt.month_d = m.m::date;

  select coalesce(array_agg(coalesce(cnt.c, 0) order by m.m asc), array[]::integer[])
  into v_comp_spark
  from generate_series(v_curr_month - interval '4 months', v_curr_month, interval '1 month') as m(m)
  left join (
    select date_trunc('month', (s.updated_at at time zone 'Africa/Tunis')::date)::date as month_d, count(*)::integer as c
    from public.students s
    where (p_only_uid is null or s.assigned_to = p_only_uid)
      and s.status = 'completed'
      and (s.updated_at at time zone 'Africa/Tunis')::date >= (v_curr_month - interval '4 months')::date
    group by 1
  ) cnt on cnt.month_d = m.m::date;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.total_owed_minor desc, t.currency asc), '[]'::jsonb)
  into v_owed_by_currency
  from (
    with scoped_fees as (
      select af.student_id, af.currency, af.amount, af.paid_on
      from public.application_fees af
      join public.students s on s.id = af.student_id
      where p_only_uid is null or s.assigned_to = p_only_uid
    ),
    scoped_pays as (
      select sp.student_id, sp.currency, sp.amount, sp.received_on
      from public.student_payments sp
      join public.students s on s.id = sp.student_id
      where p_only_uid is null or s.assigned_to = p_only_uid
    ),
    cur_owed as (
      select
        f.student_id,
        f.currency,
        greatest(0, f.paid - coalesce(p.recv, 0))::bigint as owed_minor,
        greatest(0, f.prev_paid - coalesce(p.prev_recv, 0))::bigint as prev_owed_minor
      from (
        select
          student_id,
          currency,
          sum(amount) as paid,
          coalesce(sum(amount) filter (where paid_on < v_curr_month), 0) as prev_paid
        from scoped_fees
        group by student_id, currency
      ) f
      left join (
        select
          student_id,
          currency,
          sum(amount) as recv,
          coalesce(sum(amount) filter (where received_on < v_curr_month), 0) as prev_recv
        from scoped_pays
        group by student_id, currency
      ) p on p.student_id = f.student_id and p.currency = f.currency
      where f.paid > coalesce(p.recv, 0) or f.prev_paid > coalesce(p.prev_recv, 0)
    )
    select
      currency,
      coalesce(sum(owed_minor), 0)::bigint as total_owed_minor,
      coalesce(sum(prev_owed_minor), 0)::bigint as prev_owed_minor,
      count(*) filter (where owed_minor > 0)::integer as students_count
    from cur_owed
    group by currency
    having coalesce(sum(owed_minor), 0) > 0
  ) t;

  with doc_rows as (
    select
      s.id as student_id,
      btrim(s.first_name || ' ' || s.last_name) as full_name,
      s.photo_path,
      c.code as country_code,
      count(*) filter (where sd.status = 'missing')::integer as missing_count,
      count(*) filter (where sd.status = 'rejected')::integer as rejected_count,
      min(sd.updated_at) as since_at
    from public.students s
    join public.countries c on c.id = s.country_id
    join public.student_files sf on sf.student_id = s.id and sf.status = 'open'
    join public.student_documents sd on sd.student_file_id = sf.id
      and sd.is_required = true
      and sd.excluded_at is null
      and sd.status in ('missing', 'rejected')
    where p_only_uid is null or s.assigned_to = p_only_uid
    group by s.id, s.first_name, s.last_name, s.photo_path, c.code
  )
  select
    count(*)::integer,
    count(*) filter (where dr.missing_count > 0)::integer,
    count(*) filter (where dr.rejected_count > 0)::integer,
    coalesce((select jsonb_agg(to_jsonb(mr) order by mr.since_at asc) from (select * from doc_rows order by since_at asc limit 15) mr), '[]'::jsonb)
  into v_missing_docs_count, v_missing_only_count, v_rejected_docs_count, v_missing_docs
  from doc_rows dr;

  with exp_rows as (
    select
      s.id as student_id,
      btrim(s.first_name || ' ' || s.last_name) as full_name,
      s.photo_path,
      c.code as country_code,
      s.passport_expiry,
      public.mask_sensitive_text(s.passport_number) as masked_passport,
      (s.passport_expiry < v_today) as is_expired
    from public.students s
    join public.countries c on c.id = s.country_id
    where (p_only_uid is null or s.assigned_to = p_only_uid)
      and s.passport_expiry is not null
      and s.passport_expiry <= (v_today + make_interval(months => v_warn_months))::date
  )
  select
    count(*)::integer,
    coalesce((select jsonb_agg(to_jsonb(er) order by er.passport_expiry asc) from (select * from exp_rows order by passport_expiry asc limit 15) er), '[]'::jsonb)
  into v_expiring_count, v_expiring
  from exp_rows;

  with visa_rows as (
    select
      s.id as student_id,
      btrim(s.first_name || ' ' || s.last_name) as full_name,
      s.photo_path,
      c.code as country_code,
      coalesce(sf.visa_type, '') as visa_type,
      sf.status,
      count(sd.id) filter (where sd.is_required = true and sd.excluded_at is null and sd.status <> 'validated')::integer as pending_count,
      count(sd.id) filter (where sd.is_required = true and sd.excluded_at is null)::integer as total_required_count,
      sf.created_at
    from public.student_files sf
    join public.students s on s.id = sf.student_id
    join public.countries c on c.id = s.country_id
    left join public.student_documents sd on sd.student_file_id = sf.id
    where sf.kind = 'visa'
      and sf.status = 'open'
      and (p_only_uid is null or s.assigned_to = p_only_uid)
    group by s.id, s.first_name, s.last_name, s.photo_path, c.code, sf.visa_type, sf.status, sf.created_at
  )
  select
    (select count(distinct student_id)::integer from visa_rows),
    coalesce((select jsonb_agg(to_jsonb(vr) order by vr.created_at asc) from (select * from visa_rows order by created_at asc limit 15) vr), '[]'::jsonb)
  into v_unready_visas_count, v_unready_visas;

  with student_balances as (
    select
      fees.student_id,
      fees.currency,
      (fees.paid - coalesce(pays.recv, 0))::integer as owed_minor,
      fees.earliest_paid_on
    from (
      select af.student_id, af.currency, sum(af.amount) as paid, min(af.paid_on) as earliest_paid_on
      from public.application_fees af
      group by af.student_id, af.currency
    ) fees
    left join (
      select sp.student_id, sp.currency, sum(sp.amount) as recv
      from public.student_payments sp
      group by sp.student_id, sp.currency
    ) pays on pays.student_id = fees.student_id and pays.currency = fees.currency
    where fees.paid > coalesce(pays.recv, 0)
      and fees.earliest_paid_on <= (v_today - interval '30 days')::date
  ),
  overdue_students as (
    select
      s.id as student_id,
      btrim(s.first_name || ' ' || s.last_name) as full_name,
      s.photo_path,
      c.code as country_code,
      min(sb.earliest_paid_on) as earliest_paid_on,
      (v_today - min(sb.earliest_paid_on))::integer as days_overdue,
      jsonb_agg(jsonb_build_object('currency', sb.currency, 'owed_minor', sb.owed_minor) order by sb.currency) as owed_by_currency
    from student_balances sb
    join public.students s on s.id = sb.student_id
    join public.countries c on c.id = s.country_id
    where p_only_uid is null or s.assigned_to = p_only_uid
    group by s.id, s.first_name, s.last_name, s.photo_path, c.code
  )
  select
    count(*)::integer,
    coalesce((select jsonb_agg(to_jsonb(os) order by os.earliest_paid_on asc) from (select * from overdue_students order by earliest_paid_on asc limit 15) os), '[]'::jsonb)
  into v_overdue_count, v_overdue
  from overdue_students;

  v_kpi := jsonb_build_object(
    'total_prev_month', v_total_prev,
    'completed_this_month', v_completed_this_month,
    'completed_prev_month', v_completed_prev_month,
    'registrations_sparkline', to_jsonb(v_reg_spark),
    'completed_sparkline', to_jsonb(v_comp_spark),
    'owed_by_currency', v_owed_by_currency
  );

  return jsonb_build_object(
    'totals', v_totals,
    'kpi', v_kpi,
    'recent_months', v_by_month,
    'warning_months', v_warn_months,
    'needs_attention', jsonb_build_object(
      'missing_docs_count', v_missing_docs_count,
      'missing_only_count', v_missing_only_count,
      'rejected_docs_count', v_rejected_docs_count,
      'missing_docs', v_missing_docs,
      'expiring_passports_count', v_expiring_count,
      'expiring_passports', v_expiring,
      'unready_visas_count', v_unready_visas_count,
      'unready_visas', v_unready_visas,
      'overdue_fees_count', v_overdue_count,
      'overdue_fees', v_overdue
    )
  );
end;
$$;

revoke all on function public._dashboard_core_payload(uuid) from public, anon;
grant execute on function public._dashboard_core_payload(uuid) to authenticated, service_role;

-- 12. Backfill open application files ONLY (completed and archived students/files untouched)
do $$
declare
  rec record;
begin
  for rec in
    select sf.id as file_id, s.id as student_id, s.country_id, s.level_id
    from public.students s
    join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
    where s.status = 'open'
      and sf.status = 'open'
  loop
    perform public.sync_application_file_to_effective(rec.file_id, rec.student_id, rec.country_id, rec.level_id);
  end loop;
end $$;
