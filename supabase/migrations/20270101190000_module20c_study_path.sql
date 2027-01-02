-- Module 20C: students.study_path ('university', 'training_center', 'both'),
-- DB level invariant, canonical effective_requirements() union, sync triggers,
-- search_students and export_students_csv extensions.

-- 1. Add students.study_path (existing students default to 'university')
alter table public.students
  add column if not exists study_path text not null default 'university';

alter table public.students
  drop constraint if exists students_study_path_check;

alter table public.students
  add constraint students_study_path_check
  check (study_path in ('university', 'training_center', 'both'));

create index if not exists idx_students_agency_study_path
  on public.students (agency_id, study_path);

-- 2. Enforce study_path <-> level invariant in DB
create or replace function public.enforce_student_study_path_level()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_level_code text;
begin
  select l.code into v_level_code
  from public.levels l
  where l.id = new.level_id;

  if v_level_code is null then
    raise exception 'Invalid level_id';
  end if;

  if new.study_path = 'training_center' and v_level_code <> 'formation_pro' then
    raise exception 'training_center students must use level formation_pro';
  end if;

  if new.study_path in ('university', 'both') and v_level_code = 'formation_pro' then
    raise exception 'university or both students cannot use level formation_pro';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_student_study_path_level() from public, anon, authenticated;
grant execute on function public.enforce_student_study_path_level() to service_role;

drop trigger if exists trg_enforce_student_study_path_level on public.students;
create trigger trg_enforce_student_study_path_level
  before insert or update of study_path, level_id on public.students
  for each row execute function public.enforce_student_study_path_level();

-- 3. Extend canonical single source of truth: public.effective_requirements
drop function if exists public.effective_requirements(uuid, uuid, uuid);
create or replace function public.effective_requirements(
  p_country_id uuid,
  p_level_id uuid,
  p_agency_id uuid default null,
  p_study_path text default 'university'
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
      case
        when p_study_path in ('university', 'training_center', 'both') then p_study_path
        else 'university'
      end as path,
      (select l.id from public.levels l where l.code = 'formation_pro' limit 1) as pro_level_id,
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
    select
      br.document_type_id,
      bool_or(br.needs_translation) as needs_translation,
      (array_agg(nullif(btrim(br.note), '') order by br.sort_order asc) filter (where nullif(btrim(br.note), '') is not null))[1] as note,
      min(br.sort_order) as sort_order
    from public.base_requirements br, ctx
    where br.agency_id = ctx.aid
      and br.level_id is not null
      and (
        (ctx.path in ('university', 'both') and p_level_id is not null and br.level_id = p_level_id)
        or (ctx.path in ('training_center', 'both') and ctx.pro_level_id is not null and br.level_id = ctx.pro_level_id)
      )
    group by br.document_type_id
  ),
  country_level as (
    select
      r.document_type_id,
      bool_or(r.needs_translation) as needs_translation,
      (array_agg(nullif(btrim(r.note), '') order by r.sort_order asc) filter (where nullif(btrim(r.note), '') is not null))[1] as note,
      min(r.sort_order) as sort_order
    from public.requirements r, ctx
    where r.agency_id = ctx.aid
      and p_country_id is not null
      and (
        (ctx.path in ('university', 'both') and p_level_id is not null and r.level_id = p_level_id)
        or (ctx.path in ('training_center', 'both') and ctx.pro_level_id is not null and r.level_id = ctx.pro_level_id)
      )
    group by r.document_type_id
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
    case
      when ctx.path = 'both'
        then (coalesce(cl.needs_translation, false) or coalesce(bl.needs_translation, false) or coalesce(bg.needs_translation, false))
      else coalesce(cl.needs_translation, bl.needs_translation, bg.needs_translation, false)
    end as needs_translation,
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

revoke all on function public.effective_requirements(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.effective_requirements(uuid, uuid, uuid, text) to authenticated, service_role;

-- 4. Update canonical sync helper to pass student agency_id and study_path
drop function if exists public.sync_application_file_to_effective(uuid, uuid, uuid, uuid);
create or replace function public.sync_application_file_to_effective(
  p_student_file_id uuid,
  p_student_id uuid,
  p_country_id uuid,
  p_level_id uuid,
  p_study_path text default 'university'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency_id uuid;
begin
  select s.agency_id into v_agency_id
  from public.students s
  where s.id = p_student_id;

  perform set_config('app.internal_effective_req', 'on', true);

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
  from public.effective_requirements(p_country_id, p_level_id, v_agency_id, p_study_path) eff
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

  -- Rule 8: only delete missing docs with 0 files and no override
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
      select 1 from public.effective_requirements(p_country_id, p_level_id, v_agency_id, p_study_path) eff
      where eff.document_type_id = sd.document_type_id
    );

  -- Rule 8: docs with files or progress stay optional ("Plus demandé")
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
      select 1 from public.effective_requirements(p_country_id, p_level_id, v_agency_id, p_study_path) eff
      where eff.document_type_id = sd.document_type_id
    );

  perform set_config('app.internal_effective_req', 'off', true);
  perform public.recompute_student_file_status(p_student_file_id);
end;
$$;

revoke all on function public.sync_application_file_to_effective(uuid, uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.sync_application_file_to_effective(uuid, uuid, uuid, uuid, text) to service_role;

-- 5. Update student & requirements sync triggers for study_path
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

    perform public.sync_application_file_to_effective(v_app_file_id, new.id, new.country_id, new.level_id, new.study_path);
    return new;
  end if;

  if tg_op = 'UPDATE' and (
    new.country_id is distinct from old.country_id
    or new.level_id is distinct from old.level_id
    or new.study_path is distinct from old.study_path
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

    perform public.sync_application_file_to_effective(v_app_file_id, new.id, new.country_id, new.level_id, new.study_path);
  end if;

  return new;
end;
$$;

create or replace function public.sync_open_files_on_base_requirement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency_id uuid := coalesce(new.agency_id, old.agency_id);
  v_level_id uuid := coalesce(new.level_id, old.level_id);
  v_pro_level_id uuid := (select l.id from public.levels l where l.code = 'formation_pro' limit 1);
  rec record;
begin
  for rec in
    select sf.id as file_id, s.id as student_id, s.country_id, s.level_id, s.study_path
    from public.students s
    join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
    where s.agency_id = v_agency_id
      and s.status = 'open'
      and sf.status = 'open'
      and (
        v_level_id is null
        or s.level_id = v_level_id
        or (v_pro_level_id is not null and v_level_id = v_pro_level_id and s.study_path = 'both')
      )
  loop
    perform public.sync_application_file_to_effective(rec.file_id, rec.student_id, rec.country_id, rec.level_id, rec.study_path);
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
  v_pro_level_id uuid := (select l.id from public.levels l where l.code = 'formation_pro' limit 1);
  rec record;
begin
  for rec in
    select sf.id as file_id, s.id as student_id, s.level_id, s.study_path
    from public.students s
    join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
    where s.agency_id = v_agency_id
      and s.country_id = v_country_id
      and s.status = 'open'
      and sf.status = 'open'
      and (
        s.level_id = v_level_id
        or (v_pro_level_id is not null and v_level_id = v_pro_level_id and s.study_path = 'both')
      )
  loop
    perform public.sync_application_file_to_effective(rec.file_id, rec.student_id, v_country_id, rec.level_id, rec.study_path);
  end loop;
  return coalesce(new, old);
end;
$$;

-- Update save_country_level_requirements affected count to include 'both' when editing formation_pro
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
  v_pro_level_id uuid := (select l.id from public.levels l where l.code = 'formation_pro' limit 1);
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
  where s.agency_id = v_agency_id
    and s.country_id = p_country_id
    and s.status = 'open'
    and sf.status = 'open'
    and (
      s.level_id = p_level_id
      or (v_pro_level_id is not null and p_level_id = v_pro_level_id and s.study_path = 'both')
    );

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

-- 6. Extend search_students with study_path filter and output field (keeps RLS multi-agency isolation)
drop function if exists public.search_students(text, uuid, integer, integer, uuid, public.student_file_status, uuid, uuid, uuid, text, boolean, boolean, public.student_file_status, boolean, text, integer, integer, uuid, boolean, boolean, integer);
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
  p_owed_days integer default null,
  p_study_path text default null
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
      s.study_path,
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
      and (p_study_path is null or s.study_path = p_study_path)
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

revoke all on function public.search_students(text, uuid, integer, integer, uuid, public.student_file_status, uuid, uuid, uuid, text, boolean, boolean, public.student_file_status, boolean, text, integer, integer, uuid, boolean, boolean, integer, text) from public, anon;
grant execute on function public.search_students(text, uuid, integer, integer, uuid, public.student_file_status, uuid, uuid, uuid, text, boolean, boolean, public.student_file_status, boolean, text, integer, integer, uuid, boolean, boolean, integer, text) to authenticated, service_role;

-- 7. Extend export_students_csv with study_path filter and column
drop function if exists public.export_students_csv(text, uuid, integer, integer, uuid, public.student_file_status, uuid, uuid, uuid, text, boolean, boolean, public.student_file_status, boolean, text, uuid, boolean, boolean, integer);
create or replace function public.export_students_csv(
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
  p_scholarship_id uuid default null,
  p_missing_docs boolean default false,
  p_passport_expiring boolean default false,
  p_owed_days integer default null,
  p_study_path text default null
)
returns table (
  id uuid,
  first_name text,
  last_name text,
  name_ar text,
  country_code text,
  country_name_fr text,
  country_name_en text,
  country_name_ar text,
  level_name_fr text,
  level_name_en text,
  level_name_ar text,
  study_path text,
  field_name_fr text,
  field_name_en text,
  field_name_ar text,
  assigned_to_name text,
  registered_on date,
  status public.student_file_status,
  masked_passport text,
  passport_expiry date,
  phone text,
  email text,
  application_email text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  return query
  select
    s.id,
    s.first_name,
    s.last_name,
    s.name_ar,
    c.code as country_code,
    c.name_fr as country_name_fr,
    c.name_en as country_name_en,
    c.name_ar as country_name_ar,
    l.name_fr as level_name_fr,
    l.name_en as level_name_en,
    l.name_ar as level_name_ar,
    s.study_path,
    sf.name_fr as field_name_fr,
    sf.name_en as field_name_en,
    sf.name_ar as field_name_ar,
    p.full_name as assigned_to_name,
    s.registered_on,
    s.status,
    public.mask_sensitive_text(s.passport_number) as masked_passport,
    s.passport_expiry,
    s.phone,
    s.email,
    s.application_email
  from public.students s
  join public.countries c on c.id = s.country_id
  join public.levels l on l.id = s.level_id
  left join public.study_fields sf on sf.id = s.desired_study_field_id
  left join public.profiles p on p.id = s.assigned_to
  where (p_study_path is null or s.study_path = p_study_path)
    and public._match_filtered_student(
      s.id, p_tab, p_country_id, p_year, p_month, p_level_id, p_status, p_assigned_to,
      p_university_id, p_field_id, p_app_status, p_owed_only, p_has_visa, p_visa_status,
      p_has_scholarship, p_q, p_scholarship_id, p_missing_docs, p_passport_expiring, p_owed_days
    )
  order by s.registered_on desc, s.created_at desc, s.id desc
  limit 10000;
end;
$$;

revoke all on function public.export_students_csv(
  text, uuid, integer, integer, uuid, public.student_file_status, uuid,
  uuid, uuid, text, boolean, boolean, public.student_file_status, boolean,
  text, uuid, boolean, boolean, integer, text
) from public, anon;

grant execute on function public.export_students_csv(
  text, uuid, integer, integer, uuid, public.student_file_status, uuid,
  uuid, uuid, text, boolean, boolean, public.student_file_status, boolean,
  text, uuid, boolean, boolean, integer, text
) to authenticated, service_role;
