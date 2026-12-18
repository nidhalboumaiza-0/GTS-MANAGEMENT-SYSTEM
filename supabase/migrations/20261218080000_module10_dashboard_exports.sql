-- Module 10: Dashboard SQL aggregations (admin & employee), extended search_students filters,
-- and admin-only filtered CSV export RPC (never exposing raw passport numbers or sensitive docs).

create or replace function public.get_passport_warning_months()
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select case
        when (value #>> '{}') ~ '^\d+$' and (value #>> '{}')::integer > 0
        then (value #>> '{}')::integer
        else null
      end
      from public.app_settings
      where key = 'passport_expiry_warning_months'
      limit 1
    ),
    6
  );
$$;

-- Helper predicate shared by search_students and export_students_csv
create or replace function public._match_filtered_student(
  p_student_id uuid,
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
  p_owed_days integer default null
)
returns boolean
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_norm_q text := public.normalize_search_text(p_q);
  v_digits_q text := public.extract_phone_digits(p_q);
  v_is_phone_query boolean := length(public.extract_phone_digits(p_q)) >= 3
    and coalesce(p_q, '') !~ '[[:alpha:]]';
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_warn_months integer := public.get_passport_warning_months();
  v_s record;
begin
  select
    s.id,
    s.country_id,
    s.level_id,
    s.desired_study_field_id,
    s.assigned_to,
    s.registered_on,
    s.status,
    s.passport_expiry,
    s.phone,
    s.search_text
  into v_s
  from public.students s
  where s.id = p_student_id;

  if not found then
    return false;
  end if;

  if p_tab = 'mine' and v_s.assigned_to <> v_uid then return false; end if;
  if p_country_id is not null and v_s.country_id <> p_country_id then return false; end if;
  if p_year is not null and extract(year from v_s.registered_on)::integer <> p_year then return false; end if;
  if p_month is not null and extract(month from v_s.registered_on)::integer <> p_month then return false; end if;
  if p_level_id is not null and v_s.level_id <> p_level_id then return false; end if;
  if p_status is not null and v_s.status <> p_status then return false; end if;
  if p_assigned_to is not null and v_s.assigned_to <> p_assigned_to then return false; end if;
  if p_field_id is not null and v_s.desired_study_field_id is distinct from p_field_id then return false; end if;

  if p_university_id is not null or p_app_status is not null then
    if not exists (
      select 1 from public.applications a
      where a.student_id = v_s.id
        and (p_university_id is null or a.university_id = p_university_id)
        and (p_app_status is null or a.status = p_app_status)
    ) then
      return false;
    end if;
  end if;

  if coalesce(p_owed_only, false) or p_owed_days is not null then
    if not exists (
      select 1
      from (
        select af.currency, coalesce(sum(af.amount), 0) as paid
        from public.application_fees af
        where af.student_id = v_s.id
        group by af.currency
      ) fees
      left join (
        select sp.currency, coalesce(sum(sp.amount), 0) as recv
        from public.student_payments sp
        where sp.student_id = v_s.id
        group by sp.currency
      ) pays on pays.currency = fees.currency
      where fees.paid > coalesce(pays.recv, 0)
        and (
          p_owed_days is null
          or exists (
            select 1 from public.application_fees af2
            where af2.student_id = v_s.id
              and af2.currency = fees.currency
              and af2.paid_on <= (v_today - make_interval(days => p_owed_days))::date
          )
        )
    ) then
      return false;
    end if;
  end if;

  if p_has_visa is true or p_visa_status is not null then
    if not exists (
      select 1 from public.student_files sf
      where sf.student_id = v_s.id and sf.kind = 'visa'
        and (p_visa_status is null or sf.status = p_visa_status)
    ) then
      return false;
    end if;
  elsif p_has_visa is false and p_visa_status is null then
    if exists (select 1 from public.student_files sf where sf.student_id = v_s.id and sf.kind = 'visa') then
      return false;
    end if;
  end if;

  if p_has_scholarship is true or p_scholarship_id is not null then
    if not exists (
      select 1 from public.student_files sf
      where sf.student_id = v_s.id and sf.kind = 'scholarship'
        and (p_scholarship_id is null or sf.scholarship_id = p_scholarship_id)
    ) then
      return false;
    end if;
  elsif p_has_scholarship is false then
    if exists (select 1 from public.student_files sf where sf.student_id = v_s.id and sf.kind = 'scholarship') then
      return false;
    end if;
  end if;

  if coalesce(p_missing_docs, false) then
    if not exists (
      select 1
      from public.student_files sf
      join public.student_documents sd on sd.student_file_id = sf.id
      where sf.student_id = v_s.id
        and sf.status = 'open'
        and sd.is_required = true
        and sd.status in ('missing', 'rejected')
    ) then
      return false;
    end if;
  end if;

  if coalesce(p_passport_expiring, false) then
    if v_s.passport_expiry is null or v_s.passport_expiry > (v_today + make_interval(months => v_warn_months))::date then
      return false;
    end if;
  end if;

  if v_norm_q <> '' then
    if exists (
      select 1 from unnest(regexp_split_to_array(v_norm_q, '\s+')) as tok
      where tok <> '' and v_s.search_text not like '%' || tok || '%'
    ) and not (
      v_is_phone_query and public.extract_phone_digits(v_s.phone) like '%' || v_digits_q || '%'
    ) then
      return false;
    end if;
  end if;

  return true;
end;
$$;

-- Replace 17-param search_students cleanly with 21-param version (avoids PostgREST overload ambiguity)
drop function if exists public.search_students(
  text, uuid, integer, integer, uuid, public.student_file_status, uuid,
  uuid, uuid, text, boolean, boolean, public.student_file_status, boolean,
  text, integer, integer
);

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
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := greatest(1, least(100, coalesce(p_page_size, 25)));
  v_offset integer := (v_page - 1) * v_page_size;
  v_total_count integer := 0;
  v_month_counts jsonb := '[]'::jsonb;
  v_items jsonb := '[]'::jsonb;
begin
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
      s.created_at
    from public.students s
    where public._match_filtered_student(
      s.id, p_tab, p_country_id, p_year, p_month, p_level_id, p_status, p_assigned_to,
      p_university_id, p_field_id, p_app_status, p_owed_only, p_has_visa, p_visa_status,
      p_has_scholarship, p_q, p_scholarship_id, p_missing_docs, p_passport_expiring, p_owed_days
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
  )
  select
    coalesce((select sum(ma.month_count)::integer from month_agg ma), 0),
    coalesce(
      (select jsonb_agg(jsonb_build_object('month', ma.month_key, 'count', ma.month_count) order by ma.month_key desc) from month_agg ma),
      '[]'::jsonb
    ),
    coalesce(
      (select jsonb_agg(to_jsonb(p) order by p.registered_on desc, p.created_at desc, p.id desc) from paged p),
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

revoke all on function public.search_students(
  text, uuid, integer, integer, uuid, public.student_file_status, uuid,
  uuid, uuid, text, boolean, boolean, public.student_file_status, boolean,
  text, integer, integer, uuid, boolean, boolean, integer
) from public;

grant execute on function public.search_students(
  text, uuid, integer, integer, uuid, public.student_file_status, uuid,
  uuid, uuid, text, boolean, boolean, public.student_file_status, boolean,
  text, integer, integer, uuid, boolean, boolean, integer
) to authenticated;

-- Admin-only filtered student CSV export RPC (masked passport only, no sensitive docs)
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
  p_owed_days integer default null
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
  where public._match_filtered_student(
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
  text, uuid, boolean, boolean, integer
) from public;

grant execute on function public.export_students_csv(
  text, uuid, integer, integer, uuid, public.student_file_status, uuid,
  uuid, uuid, text, boolean, boolean, public.student_file_status, boolean,
  text, uuid, boolean, boolean, integer
) to authenticated;

-- Internal SQL builder for needs_attention + totals (reused by employee and admin dashboard RPCs)
create or replace function public._dashboard_core_payload(p_only_uid uuid default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_warn_months integer := public.get_passport_warning_months();
  v_totals jsonb;
  v_missing_docs_count integer := 0;
  v_missing_docs jsonb := '[]'::jsonb;
  v_expiring_count integer := 0;
  v_expiring jsonb := '[]'::jsonb;
  v_unready_visas_count integer := 0;
  v_unready_visas jsonb := '[]'::jsonb;
  v_overdue_count integer := 0;
  v_overdue jsonb := '[]'::jsonb;
begin
  select jsonb_build_object(
    'total', count(*)::integer,
    'open', count(*) filter (where s.status = 'open')::integer,
    'completed', count(*) filter (where s.status = 'completed')::integer,
    'archived', count(*) filter (where s.status = 'archived')::integer
  )
  into v_totals
  from public.students s
  where p_only_uid is null or s.assigned_to = p_only_uid;

  with missing_rows as (
    select
      s.id as student_id,
      btrim(s.first_name || ' ' || s.last_name) as full_name,
      c.code as country_code,
      count(*) filter (where sd.status = 'missing')::integer as missing_count,
      count(*) filter (where sd.status = 'rejected')::integer as rejected_count,
      min(sd.updated_at) as since_at
    from public.students s
    join public.countries c on c.id = s.country_id
    join public.student_files sf on sf.student_id = s.id and sf.status = 'open'
    join public.student_documents sd on sd.student_file_id = sf.id
      and sd.is_required = true and sd.status in ('missing', 'rejected')
    where p_only_uid is null or s.assigned_to = p_only_uid
    group by s.id, s.first_name, s.last_name, c.code
  )
  select
    count(*)::integer,
    coalesce((select jsonb_agg(to_jsonb(mr) order by mr.since_at asc) from (select * from missing_rows order by since_at asc limit 15) mr), '[]'::jsonb)
  into v_missing_docs_count, v_missing_docs
  from missing_rows;

  with exp_rows as (
    select
      s.id as student_id,
      btrim(s.first_name || ' ' || s.last_name) as full_name,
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
      c.code as country_code,
      coalesce(sf.visa_type, '') as visa_type,
      sf.status,
      count(sd.id) filter (where sd.is_required = true and sd.status <> 'validated')::integer as pending_count,
      count(sd.id) filter (where sd.is_required = true)::integer as total_required_count,
      sf.created_at
    from public.student_files sf
    join public.students s on s.id = sf.student_id
    join public.countries c on c.id = s.country_id
    left join public.student_documents sd on sd.student_file_id = sf.id
    where sf.kind = 'visa'
      and sf.status = 'open'
      and (p_only_uid is null or s.assigned_to = p_only_uid)
    group by s.id, s.first_name, s.last_name, c.code, sf.visa_type, sf.status, sf.created_at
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
      c.code as country_code,
      min(sb.earliest_paid_on) as earliest_paid_on,
      (v_today - min(sb.earliest_paid_on))::integer as days_overdue,
      jsonb_agg(jsonb_build_object('currency', sb.currency, 'owed_minor', sb.owed_minor) order by sb.currency) as owed_by_currency
    from student_balances sb
    join public.students s on s.id = sb.student_id
    join public.countries c on c.id = s.country_id
    where p_only_uid is null or s.assigned_to = p_only_uid
    group by s.id, s.first_name, s.last_name, c.code
  )
  select
    count(*)::integer,
    coalesce((select jsonb_agg(to_jsonb(os) order by os.earliest_paid_on asc) from (select * from overdue_students order by earliest_paid_on asc limit 15) os), '[]'::jsonb)
  into v_overdue_count, v_overdue
  from overdue_students;

  return jsonb_build_object(
    'totals', v_totals,
    'warning_months', v_warn_months,
    'needs_attention', jsonb_build_object(
      'missing_docs_count', v_missing_docs_count,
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

-- Employee dashboard RPC: scoped to current staff member's own students
create or replace function public.get_employee_dashboard_data()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;
  return public._dashboard_core_payload(v_uid);
end;
$$;

revoke all on function public.get_employee_dashboard_data() from public;
grant execute on function public.get_employee_dashboard_data() to authenticated;

-- Admin dashboard RPC: full agency charts, applications, fees per currency, fields, scholarships
create or replace function public.get_admin_dashboard_data()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_core jsonb;
  v_current_month date := date_trunc('month', (now() at time zone 'Africa/Tunis')::date)::date;
  v_by_country jsonb := '[]'::jsonb;
  v_by_level jsonb := '[]'::jsonb;
  v_by_month jsonb := '[]'::jsonb;
  v_by_employee jsonb := '[]'::jsonb;
  v_app_by_status jsonb := '[]'::jsonb;
  v_app_by_university jsonb := '[]'::jsonb;
  v_app_by_month jsonb := '[]'::jsonb;
  v_fields jsonb := '[]'::jsonb;
  v_fees_by_month jsonb := '[]'::jsonb;
  v_owed_by_currency jsonb := '[]'::jsonb;
  v_scholarships jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  v_core := public._dashboard_core_payload(null);

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.count desc, t.name_en asc), '[]'::jsonb)
  into v_by_country
  from (
    select c.id, c.code, c.name_fr, c.name_en, c.name_ar, count(s.id)::integer as count
    from public.students s
    join public.countries c on c.id = s.country_id
    group by c.id, c.code, c.name_fr, c.name_en, c.name_ar
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.sort_order asc, t.name_en asc), '[]'::jsonb)
  into v_by_level
  from (
    select l.id, l.code, l.name_fr, l.name_en, l.name_ar, l.sort_order, count(s.id)::integer as count
    from public.levels l
    join public.students s on s.level_id = l.id
    group by l.id, l.code, l.name_fr, l.name_en, l.name_ar, l.sort_order
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.m, 'YYYY-MM'), 'count', coalesce(cnt.c, 0)) order by m.m asc), '[]'::jsonb)
  into v_by_month
  from generate_series(v_current_month - interval '11 months', v_current_month, interval '1 month') as m(m)
  left join (
    select date_trunc('month', s.registered_on)::date as month_d, count(*)::integer as c
    from public.students s
    where s.registered_on >= (v_current_month - interval '11 months')::date
    group by 1
  ) cnt on cnt.month_d = m.m::date;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.count desc, t.full_name asc), '[]'::jsonb)
  into v_by_employee
  from (
    select p.id, p.full_name, p.is_active, count(s.id)::integer as count
    from public.students s
    join public.profiles p on p.id = s.assigned_to
    group by p.id, p.full_name, p.is_active
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.applications_count desc, t.status asc), '[]'::jsonb)
  into v_app_by_status
  from (
    select a.status, count(*)::integer as applications_count, count(distinct a.student_id)::integer as students_count
    from public.applications a
    group by a.status
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.applications_count desc, t.university_name asc), '[]'::jsonb)
  into v_app_by_university
  from (
    select
      u.id as university_id,
      u.name as university_name,
      c.code as country_code,
      count(a.id)::integer as applications_count,
      count(distinct a.student_id)::integer as students_count
    from public.applications a
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    group by u.id, u.name, c.code
    order by applications_count desc, u.name asc
    limit 12
  ) t;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'month', to_char(m.m, 'YYYY-MM'),
        'applications_count', coalesce(cnt.app_c, 0),
        'students_count', coalesce(cnt.stu_c, 0)
      )
      order by m.m asc
    ),
    '[]'::jsonb
  )
  into v_app_by_month
  from generate_series(v_current_month - interval '11 months', v_current_month, interval '1 month') as m(m)
  left join (
    select date_trunc('month', a.applied_on)::date as month_d, count(*)::integer as app_c, count(distinct a.student_id)::integer as stu_c
    from public.applications a
    where a.applied_on >= (v_current_month - interval '11 months')::date
    group by 1
  ) cnt on cnt.month_d = m.m::date;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.students_count desc, t.applications_count desc, t.name_en asc), '[]'::jsonb)
  into v_fields
  from (
    select
      sf.id as field_id,
      sf.code,
      sf.name_fr,
      sf.name_en,
      sf.name_ar,
      count(distinct s.id)::integer as students_count,
      count(distinct a.id)::integer as applications_count
    from public.study_fields sf
    join public.students s on s.desired_study_field_id = sf.id
    left join public.applications a on a.student_id = s.id
    group by sf.id, sf.code, sf.name_fr, sf.name_en, sf.name_ar
    order by students_count desc, applications_count desc
    limit 12
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.month desc, t.currency asc), '[]'::jsonb)
  into v_fees_by_month
  from (
    select
      to_char(date_trunc('month', af.paid_on), 'YYYY-MM') as month,
      af.currency,
      sum(af.amount)::bigint as total_minor,
      count(*)::integer as fees_count
    from public.application_fees af
    where af.paid_on >= (v_current_month - interval '11 months')::date
    group by 1, af.currency
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.currency asc), '[]'::jsonb)
  into v_owed_by_currency
  from (
    with student_cur as (
      select
        fees.student_id,
        fees.currency,
        (fees.paid - coalesce(pays.recv, 0))::bigint as owed_minor
      from (
        select af.student_id, af.currency, sum(af.amount) as paid
        from public.application_fees af
        group by af.student_id, af.currency
      ) fees
      left join (
        select sp.student_id, sp.currency, sum(sp.amount) as recv
        from public.student_payments sp
        group by sp.student_id, sp.currency
      ) pays on pays.student_id = fees.student_id and pays.currency = fees.currency
      where fees.paid > coalesce(pays.recv, 0)
    )
    select currency, sum(owed_minor)::bigint as total_owed_minor, count(*)::integer as students_count
    from student_cur
    group by currency
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.files_count desc, t.name asc), '[]'::jsonb)
  into v_scholarships
  from (
    select
      sc.id as scholarship_id,
      sc.name,
      c.code as country_code,
      count(sf.id)::integer as files_count,
      count(distinct sf.student_id)::integer as students_count
    from public.student_files sf
    join public.scholarships sc on sc.id = sf.scholarship_id
    left join public.countries c on c.id = sc.country_id
    where sf.kind = 'scholarship'
    group by sc.id, sc.name, c.code
  ) t;

  return v_core || jsonb_build_object(
    'by_country', v_by_country,
    'by_level', v_by_level,
    'by_month', v_by_month,
    'by_employee', v_by_employee,
    'applications', jsonb_build_object(
      'by_status', v_app_by_status,
      'by_university', v_app_by_university,
      'by_month', v_app_by_month,
      'most_used_fields', v_fields,
      'fees_paid_by_month', v_fees_by_month,
      'owed_by_currency', v_owed_by_currency
    ),
    'scholarships', v_scholarships
  );
end;
$$;

revoke all on function public.get_admin_dashboard_data() from public;
grant execute on function public.get_admin_dashboard_data() to authenticated;
