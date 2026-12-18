-- Module 10 follow-up: change dashboard registrations & applications monthly charts to last 5 months
-- (current month included) while keeping fees_paid_by_month at 12 months.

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

  -- Last 5 months (current month included)
  select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.m, 'YYYY-MM'), 'count', coalesce(cnt.c, 0)) order by m.m asc), '[]'::jsonb)
  into v_by_month
  from generate_series(v_current_month - interval '4 months', v_current_month, interval '1 month') as m(m)
  left join (
    select date_trunc('month', s.registered_on)::date as month_d, count(*)::integer as c
    from public.students s
    where s.registered_on >= (v_current_month - interval '4 months')::date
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

  -- Last 5 months (current month included)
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
  from generate_series(v_current_month - interval '4 months', v_current_month, interval '1 month') as m(m)
  left join (
    select date_trunc('month', a.applied_on)::date as month_d, count(*)::integer as app_c, count(distinct a.student_id)::integer as stu_c
    from public.applications a
    where a.applied_on >= (v_current_month - interval '4 months')::date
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

  -- Fees paid stays 12 months (yearly financial view)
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
