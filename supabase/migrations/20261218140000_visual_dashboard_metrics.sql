-- Module 10B (Part 2): Visual Dashboard SQL metrics (KPI trends, 5-month sparklines, separated missing/rejected attention counts, scoped employee visuals)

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
      and sd.is_required = true and sd.status in ('missing', 'rejected')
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
