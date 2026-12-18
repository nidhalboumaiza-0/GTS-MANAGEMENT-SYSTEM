-- Module 10B (Part 3): Statistics metrics, lifecycle timestamps (completed_at, decided_at), triggers, backfill, indexes, and SQL RPC

-- 1. Lifecycle timestamps for accurate completion & decision time metrics
alter table public.students
  add column if not exists completed_at timestamptz;

alter table public.applications
  add column if not exists decided_at timestamptz;

create or replace function public.sync_student_completed_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'completed' and new.completed_at is null then
      new.completed_at := now();
    end if;
    return new;
  end if;

  if old.status is distinct from new.status then
    if new.status = 'completed' then
      new.completed_at := now();
    elsif new.status = 'open' then
      new.completed_at := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_student_completed_at on public.students;
create trigger trg_sync_student_completed_at
  before insert or update of status on public.students
  for each row execute function public.sync_student_completed_at();

create or replace function public.sync_application_decided_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_decision boolean := new.status in ('accepted', 'refused', 'withdrawn');
  v_was_decision boolean := case when tg_op = 'UPDATE' then old.status in ('accepted', 'refused', 'withdrawn') else false end;
begin
  if tg_op = 'INSERT' then
    if v_is_decision and new.decided_at is null then
      new.decided_at := now();
    end if;
    return new;
  end if;

  if old.status is distinct from new.status then
    if v_is_decision and not v_was_decision then
      new.decided_at := now();
    elsif not v_is_decision then
      new.decided_at := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_application_decided_at on public.applications;
create trigger trg_sync_application_decided_at
  before insert or update of status on public.applications
  for each row execute function public.sync_application_decided_at();

-- Backfill completed_at from activity_log, falling back to students.updated_at when no history exists
with completion_logs as (
  select distinct on (al.entity_id)
    al.entity_id as student_id,
    al.created_at
  from public.activity_log al
  where al.entity = 'students'
    and al.entity_id is not null
    and (al.changes -> 'status' ->> 'after') = 'completed'
  order by al.entity_id, al.created_at desc
)
update public.students s
set completed_at = coalesce(cl.created_at, s.updated_at)
from (
  select s2.id, cl2.created_at
  from public.students s2
  left join completion_logs cl2 on cl2.student_id = s2.id
  where s2.status = 'completed' and s2.completed_at is null
) cl
where s.id = cl.id;

-- Backfill decided_at from activity_log, falling back to applications.updated_at when no history exists
with decision_logs as (
  select distinct on (al.entity_id)
    al.entity_id as app_id,
    al.created_at
  from public.activity_log al
  where al.entity = 'applications'
    and al.entity_id is not null
    and (al.changes -> 'status' ->> 'after') in ('accepted', 'refused', 'withdrawn')
  order by al.entity_id, al.created_at desc
)
update public.applications a
set decided_at = coalesce(dl.created_at, a.updated_at)
from (
  select a2.id, dl2.created_at
  from public.applications a2
  left join decision_logs dl2 on dl2.app_id = a2.id
  where a2.status in ('accepted', 'refused', 'withdrawn') and a2.decided_at is null
) dl
where a.id = dl.id;

-- 2. Performance indexes for fast Statistics aggregations (<1s with 500+ students)
create index if not exists idx_students_reg_country_level_staff
  on public.students (registered_on, country_id, level_id, assigned_to);

create index if not exists idx_students_completed_at
  on public.students (completed_at)
  where completed_at is not null;

create index if not exists idx_applications_applied_univ_status
  on public.applications (applied_on, university_id, status);

create index if not exists idx_application_fees_paid_cur_stu
  on public.application_fees (paid_on, currency, student_id);

create index if not exists idx_student_payments_recv_cur_stu
  on public.student_payments (received_on, currency, student_id);

create index if not exists idx_activity_log_created_actor
  on public.activity_log (created_at, actor_id);

-- 3. Tab-scoped SQL Statistics RPC (security invoker, RLS + is_admin enforced)
create or replace function public._stats_overview(
  p_start date,
  p_end date,
  p_prev_start date,
  p_prev_end date,
  p_country_id uuid,
  p_level_id uuid,
  p_assigned_to uuid
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_granularity text := case when (p_end - p_start) <= 95 then 'week' else 'month' end;
  v_step interval := case when (p_end - p_start) <= 95 then interval '1 week' else interval '1 month' end;
  v_kpi jsonb;
  v_series jsonb := '[]'::jsonb;
  v_by_country jsonb := '[]'::jsonb;
  v_by_level jsonb := '[]'::jsonb;
  v_by_field jsonb := '[]'::jsonb;
  v_funnel jsonb := '{}'::jsonb;
begin
  with scoped_students as (
    select s.id, s.country_id, s.level_id, s.desired_study_field_id, s.registered_on, s.status, s.completed_at
    from public.students s
    where (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
  ),
  cur_kpi as (
    select
      (select count(*)::integer from scoped_students where registered_on between p_start and p_end) as registered,
      (select count(*)::integer from scoped_students where completed_at is not null and (completed_at at time zone 'Africa/Tunis')::date between p_start and p_end) as completed_files,
      (select count(*)::integer from public.applications a join scoped_students ss on ss.id = a.student_id where a.applied_on between p_start and p_end) as applications_sent,
      (select count(*)::integer from public.applications a join scoped_students ss on ss.id = a.student_id where a.status = 'accepted' and coalesce((a.decided_at at time zone 'Africa/Tunis')::date, a.applied_on) between p_start and p_end) as acceptances,
      (select count(distinct sf.student_id)::integer from public.student_files sf join scoped_students ss on ss.id = sf.student_id where sf.kind = 'visa' and sf.status = 'completed' and (sf.updated_at at time zone 'Africa/Tunis')::date between p_start and p_end) as visa_granted
  ),
  prev_kpi as (
    select
      (select count(*)::integer from scoped_students where p_prev_start is not null and registered_on between p_prev_start and p_prev_end) as registered,
      (select count(*)::integer from scoped_students where p_prev_start is not null and completed_at is not null and (completed_at at time zone 'Africa/Tunis')::date between p_prev_start and p_prev_end) as completed_files,
      (select count(*)::integer from public.applications a join scoped_students ss on ss.id = a.student_id where p_prev_start is not null and a.applied_on between p_prev_start and p_prev_end) as applications_sent,
      (select count(*)::integer from public.applications a join scoped_students ss on ss.id = a.student_id where p_prev_start is not null and a.status = 'accepted' and coalesce((a.decided_at at time zone 'Africa/Tunis')::date, a.applied_on) between p_prev_start and p_prev_end) as acceptances,
      (select count(distinct sf.student_id)::integer from public.student_files sf join scoped_students ss on ss.id = sf.student_id where p_prev_start is not null and sf.kind = 'visa' and sf.status = 'completed' and (sf.updated_at at time zone 'Africa/Tunis')::date between p_prev_start and p_prev_end) as visa_granted
  )
  select jsonb_build_object(
    'current', row_to_json(ck)::jsonb,
    'previous', case when p_prev_start is not null then row_to_json(pk)::jsonb else null end
  )
  into v_kpi
  from cur_kpi ck cross join prev_kpi pk;

  with cur_buckets as (
    select
      date_trunc(v_granularity, gs.d)::date as bucket_d,
      row_number() over (order by gs.d) as idx
    from generate_series(date_trunc(v_granularity, p_start)::timestamp, date_trunc(v_granularity, p_end)::timestamp, v_step) as gs(d)
  ),
  cur_counts as (
    select date_trunc(v_granularity, s.registered_on)::date as bucket_d, count(*)::integer as c
    from public.students s
    where s.registered_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by 1
  ),
  prev_buckets as (
    select
      date_trunc(v_granularity, gs.d)::date as bucket_d,
      row_number() over (order by gs.d) as idx
    from generate_series(
      case when p_prev_start is not null then date_trunc(v_granularity, p_prev_start)::timestamp else null end,
      case when p_prev_end is not null then date_trunc(v_granularity, p_prev_end)::timestamp else null end,
      v_step
    ) as gs(d)
    where p_prev_start is not null and p_prev_end is not null
  ),
  prev_counts as (
    select date_trunc(v_granularity, s.registered_on)::date as bucket_d, count(*)::integer as c
    from public.students s
    where p_prev_start is not null
      and s.registered_on between p_prev_start and p_prev_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by 1
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'bucket', to_char(cb.bucket_d, 'YYYY-MM-DD'),
      'count', coalesce(cc.c, 0),
      'previous_count', case when p_prev_start is not null then coalesce(pc.c, 0) else null end
    ) order by cb.bucket_d asc
  ), '[]'::jsonb)
  into v_series
  from cur_buckets cb
  left join cur_counts cc on cc.bucket_d = cb.bucket_d
  left join prev_buckets pb on pb.idx = cb.idx
  left join prev_counts pc on pc.bucket_d = pb.bucket_d;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.count desc, t.name_en asc), '[]'::jsonb)
  into v_by_country
  from (
    select c.id, c.code, c.name_fr, c.name_en, c.name_ar, count(s.id)::integer as count
    from public.students s
    join public.countries c on c.id = s.country_id
    where s.registered_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by c.id, c.code, c.name_fr, c.name_en, c.name_ar
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.sort_order asc, t.name_en asc), '[]'::jsonb)
  into v_by_level
  from (
    select l.id, l.code, l.name_fr, l.name_en, l.name_ar, l.sort_order, count(s.id)::integer as count
    from public.students s
    join public.levels l on l.id = s.level_id
    where s.registered_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by l.id, l.code, l.name_fr, l.name_en, l.name_ar, l.sort_order
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.count desc, t.name_en asc), '[]'::jsonb)
  into v_by_field
  from (
    select sf.id, sf.code, sf.name_fr, sf.name_en, sf.name_ar, count(s.id)::integer as count
    from public.students s
    join public.study_fields sf on sf.id = s.desired_study_field_id
    where s.registered_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by sf.id, sf.code, sf.name_fr, sf.name_en, sf.name_ar
    order by count desc
    limit 10
  ) t;

  select jsonb_build_object(
    'registered', count(*)::integer,
    'file_complete', count(*) filter (where s.status = 'completed' or s.completed_at is not null)::integer,
    'applied', count(*) filter (where exists (select 1 from public.applications a where a.student_id = s.id))::integer,
    'accepted', count(*) filter (where exists (select 1 from public.applications a where a.student_id = s.id and a.status = 'accepted'))::integer,
    'visa_obtained', count(*) filter (where exists (select 1 from public.student_files sf where sf.student_id = s.id and sf.kind = 'visa' and sf.status = 'completed'))::integer
  )
  into v_funnel
  from public.students s
  where s.registered_on between p_start and p_end
    and (p_country_id is null or s.country_id = p_country_id)
    and (p_level_id is null or s.level_id = p_level_id)
    and (p_assigned_to is null or s.assigned_to = p_assigned_to);

  return jsonb_build_object(
    'granularity', v_granularity,
    'kpi', v_kpi,
    'registrations_series', v_series,
    'by_country', v_by_country,
    'by_level', v_by_level,
    'by_field', v_by_field,
    'funnel', v_funnel
  );
end;
$$;

create or replace function public._stats_applications(
  p_start date,
  p_end date,
  p_country_id uuid,
  p_level_id uuid,
  p_assigned_to uuid
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_summary jsonb;
  v_by_country jsonb := '[]'::jsonb;
  v_top_universities jsonb := '[]'::jsonb;
  v_by_month jsonb := '[]'::jsonb;
begin
  with scoped_apps as (
    select
      a.id, a.student_id, a.university_id, a.applied_on, a.status, a.decided_at,
      u.name as university_name, u.country_id, c.code as country_code,
      c.name_fr, c.name_en, c.name_ar
    from public.applications a
    join public.students s on s.id = a.student_id
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    where a.applied_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
  )
  select
    jsonb_build_object(
      'total_applications', count(*)::integer,
      'accepted_count', count(*) filter (where status = 'accepted')::integer,
      'refused_count', count(*) filter (where status = 'refused')::integer,
      'decided_count', count(*) filter (where status in ('accepted', 'refused'))::integer,
      'avg_decision_days', coalesce(round(avg(greatest(0, ((decided_at at time zone 'Africa/Tunis')::date - applied_on))) filter (where decided_at is not null), 1), 0)
    )
  into v_summary
  from scoped_apps;

  with scoped_apps as (
    select a.status, c.id as country_id, c.code, c.name_fr, c.name_en, c.name_ar
    from public.applications a
    join public.students s on s.id = a.student_id
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    where a.applied_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
  )
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.total_apps desc, t.name_en asc), '[]'::jsonb)
  into v_by_country
  from (
    select
      country_id as id, code, name_fr, name_en, name_ar,
      count(*)::integer as total_apps,
      count(*) filter (where status = 'accepted')::integer as accepted_count,
      count(*) filter (where status in ('accepted', 'refused'))::integer as decided_count
    from scoped_apps
    group by country_id, code, name_fr, name_en, name_ar
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.total_apps desc, t.university_name asc), '[]'::jsonb)
  into v_top_universities
  from (
    select
      u.id as university_id,
      u.name as university_name,
      c.code as country_code,
      count(*)::integer as total_apps,
      count(*) filter (where a.status = 'accepted')::integer as accepted_count,
      count(*) filter (where a.status in ('accepted', 'refused'))::integer as decided_count
    from public.applications a
    join public.students s on s.id = a.student_id
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    where a.applied_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by u.id, u.name, c.code
    order by total_apps desc, u.name asc
    limit 10
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.month asc), '[]'::jsonb)
  into v_by_month
  from (
    select
      to_char(date_trunc('month', a.applied_on), 'YYYY-MM') as month,
      count(*) filter (where a.status = 'preparing')::integer as preparing,
      count(*) filter (where a.status = 'submitted')::integer as submitted,
      count(*) filter (where a.status = 'accepted')::integer as accepted,
      count(*) filter (where a.status = 'refused')::integer as refused,
      count(*) filter (where a.status = 'withdrawn')::integer as withdrawn,
      count(*)::integer as total
    from public.applications a
    join public.students s on s.id = a.student_id
    where a.applied_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by 1
    order by 1 asc
  ) t;

  return jsonb_build_object(
    'summary', v_summary,
    'by_country', v_by_country,
    'top_universities', v_top_universities,
    'by_month', v_by_month
  );
end;
$$;

create or replace function public._stats_documents(
  p_start date,
  p_end date,
  p_country_id uuid,
  p_level_id uuid,
  p_assigned_to uuid
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_avg_days numeric := 0;
  v_waiting_translation integer := 0;
  v_top_missing jsonb := '[]'::jsonb;
  v_rejected_by_type jsonb := '[]'::jsonb;
  v_rejection_reasons jsonb := '[]'::jsonb;
begin
  select coalesce(round(avg(greatest(0, ((s.completed_at at time zone 'Africa/Tunis')::date - s.registered_on))), 1), 0)
  into v_avg_days
  from public.students s
  where s.completed_at is not null
    and (s.completed_at at time zone 'Africa/Tunis')::date between p_start and p_end
    and (p_country_id is null or s.country_id = p_country_id)
    and (p_level_id is null or s.level_id = p_level_id)
    and (p_assigned_to is null or s.assigned_to = p_assigned_to);

  select count(*)::integer
  into v_waiting_translation
  from public.student_documents sd
  join public.students s on s.id = sd.student_id
  where sd.status = 'to_translate'
    and (p_country_id is null or s.country_id = p_country_id)
    and (p_level_id is null or s.level_id = p_level_id)
    and (p_assigned_to is null or s.assigned_to = p_assigned_to);

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.count desc, t.name_en asc), '[]'::jsonb)
  into v_top_missing
  from (
    select dt.id, dt.code, dt.name_fr, dt.name_en, dt.name_ar, count(sd.id)::integer as count
    from public.student_documents sd
    join public.document_types dt on dt.id = sd.document_type_id
    join public.students s on s.id = sd.student_id
    where sd.is_required = true
      and sd.status = 'missing'
      and s.registered_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by dt.id, dt.code, dt.name_fr, dt.name_en, dt.name_ar
    order by count desc, dt.name_en asc
    limit 10
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.count desc, t.name_en asc), '[]'::jsonb)
  into v_rejected_by_type
  from (
    select dt.id, dt.code, dt.name_fr, dt.name_en, dt.name_ar, count(sd.id)::integer as count
    from public.student_documents sd
    join public.document_types dt on dt.id = sd.document_type_id
    join public.students s on s.id = sd.student_id
    where sd.status = 'rejected'
      and (sd.status_changed_at at time zone 'Africa/Tunis')::date between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by dt.id, dt.code, dt.name_fr, dt.name_en, dt.name_ar
    order by count desc, dt.name_en asc
    limit 10
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.count desc, t.reason asc), '[]'::jsonb)
  into v_rejection_reasons
  from (
    select btrim(sd.rejection_reason) as reason, count(*)::integer as count
    from public.student_documents sd
    join public.students s on s.id = sd.student_id
    where sd.status = 'rejected'
      and sd.rejection_reason is not null
      and btrim(sd.rejection_reason) <> ''
      and (sd.status_changed_at at time zone 'Africa/Tunis')::date between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by btrim(sd.rejection_reason)
    order by count desc, reason asc
    limit 8
  ) t;

  return jsonb_build_object(
    'avg_complete_days', v_avg_days,
    'waiting_translation_count', v_waiting_translation,
    'top_missing', v_top_missing,
    'rejected_by_type', v_rejected_by_type,
    'rejection_reasons', v_rejection_reasons
  );
end;
$$;

create or replace function public._stats_finance(
  p_start date,
  p_end date,
  p_country_id uuid,
  p_level_id uuid,
  p_assigned_to uuid
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_monthly jsonb := '[]'::jsonb;
  v_ageing jsonb := '[]'::jsonb;
  v_top_owing jsonb := '[]'::jsonb;
begin
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.currency asc, t.month asc), '[]'::jsonb)
  into v_monthly
  from (
    with scoped_fees as (
      select to_char(date_trunc('month', af.paid_on), 'YYYY-MM') as month, af.currency, sum(af.amount)::bigint as paid_minor
      from public.application_fees af
      join public.students s on s.id = af.student_id
      where af.paid_on between p_start and p_end
        and (p_country_id is null or s.country_id = p_country_id)
        and (p_level_id is null or s.level_id = p_level_id)
        and (p_assigned_to is null or s.assigned_to = p_assigned_to)
      group by 1, af.currency
    ),
    scoped_pays as (
      select to_char(date_trunc('month', sp.received_on), 'YYYY-MM') as month, sp.currency, sum(sp.amount)::bigint as received_minor
      from public.student_payments sp
      join public.students s on s.id = sp.student_id
      where sp.received_on between p_start and p_end
        and (p_country_id is null or s.country_id = p_country_id)
        and (p_level_id is null or s.level_id = p_level_id)
        and (p_assigned_to is null or s.assigned_to = p_assigned_to)
      group by 1, sp.currency
    )
    select
      coalesce(f.month, p.month) as month,
      coalesce(f.currency, p.currency) as currency,
      coalesce(f.paid_minor, 0)::bigint as paid_minor,
      coalesce(p.received_minor, 0)::bigint as received_minor
    from scoped_fees f
    full outer join scoped_pays p on p.month = f.month and p.currency = f.currency
  ) t;

  with owed_per_student as (
    select
      s.id as student_id,
      btrim(s.first_name || ' ' || s.last_name) as full_name,
      s.photo_path,
      c.code as country_code,
      f.currency,
      (f.paid - coalesce(p.recv, 0))::bigint as owed_minor,
      greatest(0, (v_today - f.earliest_paid_on))::integer as days_oldest
    from (
      select af.student_id, af.currency, sum(af.amount) as paid, min(af.paid_on) as earliest_paid_on
      from public.application_fees af
      group by af.student_id, af.currency
    ) f
    join public.students s on s.id = f.student_id
    join public.countries c on c.id = s.country_id
    left join (
      select sp.student_id, sp.currency, sum(sp.amount) as recv
      from public.student_payments sp
      group by sp.student_id, sp.currency
    ) p on p.student_id = f.student_id and p.currency = f.currency
    where f.paid > coalesce(p.recv, 0)
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
  )
  select
    coalesce((
      select jsonb_agg(row_to_json(ag)::jsonb order by ag.currency asc)
      from (
        select
          currency,
          coalesce(sum(owed_minor) filter (where days_oldest <= 30), 0)::bigint as bucket_0_30,
          coalesce(sum(owed_minor) filter (where days_oldest between 31 and 60), 0)::bigint as bucket_31_60,
          coalesce(sum(owed_minor) filter (where days_oldest between 61 and 90), 0)::bigint as bucket_61_90,
          coalesce(sum(owed_minor) filter (where days_oldest > 90), 0)::bigint as bucket_90_plus
        from owed_per_student
        group by currency
      ) ag
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(to_jsonb(top_rows))
      from (
        select student_id, full_name, photo_path, country_code, currency, owed_minor, days_oldest
        from owed_per_student
        order by owed_minor desc, days_oldest desc
        limit 10
      ) top_rows
    ), '[]'::jsonb)
  into v_ageing, v_top_owing;

  return jsonb_build_object(
    'monthly_by_currency', v_monthly,
    'ageing_by_currency', v_ageing,
    'top_owing', v_top_owing
  );
end;
$$;

create or replace function public._stats_team(
  p_start date,
  p_end date,
  p_country_id uuid,
  p_level_id uuid,
  p_assigned_to uuid
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_members jsonb := '[]'::jsonb;
  v_heatmap jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.students_count desc, t.full_name asc), '[]'::jsonb)
  into v_members
  from (
    select
      p.id as staff_id,
      p.full_name,
      p.is_active,
      (select count(*)::integer from public.students s where s.assigned_to = p.id and s.registered_on between p_start and p_end and (p_country_id is null or s.country_id = p_country_id) and (p_level_id is null or s.level_id = p_level_id)) as students_count,
      (select count(*)::integer from public.students s where s.assigned_to = p.id and s.completed_at is not null and (s.completed_at at time zone 'Africa/Tunis')::date between p_start and p_end and (p_country_id is null or s.country_id = p_country_id) and (p_level_id is null or s.level_id = p_level_id)) as completed_files,
      (select coalesce(round(avg(greatest(0, ((s.completed_at at time zone 'Africa/Tunis')::date - s.registered_on))), 1), 0) from public.students s where s.assigned_to = p.id and s.completed_at is not null and (s.completed_at at time zone 'Africa/Tunis')::date between p_start and p_end and (p_country_id is null or s.country_id = p_country_id) and (p_level_id is null or s.level_id = p_level_id)) as avg_complete_days,
      (select count(*)::integer from public.applications a join public.students s on s.id = a.student_id where a.created_by = p.id and a.applied_on between p_start and p_end and (p_country_id is null or s.country_id = p_country_id) and (p_level_id is null or s.level_id = p_level_id)) as applications_sent,
      (select count(*)::integer from public.activity_log al where al.actor_id = p.id and al.action = 'document_status_changed' and (al.changes -> 'status' ->> 'after') = 'validated' and (al.created_at at time zone 'Africa/Tunis')::date between p_start and p_end) as docs_validated
    from public.profiles p
    where p_assigned_to is null or p.id = p_assigned_to
  ) t;

  select coalesce(jsonb_agg(row_to_json(h)::jsonb), '[]'::jsonb)
  into v_heatmap
  from (
    select
      (extract(isodow from (al.created_at at time zone 'Africa/Tunis'))::integer - 1) as day_index,
      extract(hour from (al.created_at at time zone 'Africa/Tunis'))::integer as hour,
      count(*)::integer as count
    from public.activity_log al
    where (al.created_at at time zone 'Africa/Tunis')::date between p_start and p_end
      and al.actor_id is not null
      and (p_assigned_to is null or al.actor_id = p_assigned_to)
    group by 1, 2
  ) h;

  return jsonb_build_object(
    'members', v_members,
    'heatmap', v_heatmap
  );
end;
$$;

create or replace function public._stats_visa_scholarships(
  p_start date,
  p_end date,
  p_country_id uuid,
  p_level_id uuid,
  p_assigned_to uuid
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_visa_by_status jsonb := '[]'::jsonb;
  v_visa_by_country jsonb := '[]'::jsonb;
  v_scholarships jsonb := '[]'::jsonb;
begin
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.count desc, t.status asc), '[]'::jsonb)
  into v_visa_by_status
  from (
    select sf.status, count(*)::integer as count
    from public.student_files sf
    join public.students s on s.id = sf.student_id
    where sf.kind = 'visa'
      and (sf.created_at at time zone 'Africa/Tunis')::date between p_start and p_end
      and (p_country_id is null or coalesce(sf.country_id, s.country_id) = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by sf.status
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.total_count desc, t.name_en asc), '[]'::jsonb)
  into v_visa_by_country
  from (
    select
      c.id, c.code, c.name_fr, c.name_en, c.name_ar,
      count(*)::integer as total_count,
      count(*) filter (where sf.status = 'open')::integer as open_count,
      count(*) filter (where sf.status = 'completed')::integer as completed_count
    from public.student_files sf
    join public.students s on s.id = sf.student_id
    join public.countries c on c.id = coalesce(sf.country_id, s.country_id)
    where sf.kind = 'visa'
      and (sf.created_at at time zone 'Africa/Tunis')::date between p_start and p_end
      and (p_country_id is null or c.id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by c.id, c.code, c.name_fr, c.name_en, c.name_ar
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.total_files desc, t.name asc), '[]'::jsonb)
  into v_scholarships
  from (
    select
      sc.id as scholarship_id,
      sc.name,
      c.code as country_code,
      count(sf.id)::integer as total_files,
      count(*) filter (where sf.status = 'open')::integer as open_count,
      count(*) filter (where sf.status = 'completed')::integer as completed_count
    from public.student_files sf
    join public.students s on s.id = sf.student_id
    join public.scholarships sc on sc.id = sf.scholarship_id
    left join public.countries c on c.id = sc.country_id
    where sf.kind = 'scholarship'
      and (sf.created_at at time zone 'Africa/Tunis')::date between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by sc.id, sc.name, c.code
    order by total_files desc, sc.name asc
    limit 12
  ) t;

  return jsonb_build_object(
    'visa_by_status', v_visa_by_status,
    'visa_by_country', v_visa_by_country,
    'scholarships', v_scholarships
  );
end;
$$;

create or replace function public.get_statistics_data(
  p_tab text default 'overview',
  p_start date default null,
  p_end date default null,
  p_prev_start date default null,
  p_prev_end date default null,
  p_country_id uuid default null,
  p_level_id uuid default null,
  p_assigned_to uuid default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_admin boolean := public.is_admin();
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_start date := coalesce(p_start, date_trunc('month', (now() at time zone 'Africa/Tunis')::date)::date);
  v_end date := coalesce(p_end, v_today);
  v_scoped_uid uuid := case when v_is_admin then p_assigned_to else v_uid end;
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  if p_tab = 'overview' then
    return public._stats_overview(v_start, v_end, p_prev_start, p_prev_end, p_country_id, p_level_id, v_scoped_uid);
  elsif p_tab = 'applications' then
    return public._stats_applications(v_start, v_end, p_country_id, p_level_id, v_scoped_uid);
  elsif p_tab = 'documents' then
    return public._stats_documents(v_start, v_end, p_country_id, p_level_id, v_scoped_uid);
  elsif p_tab = 'finance' then
    return public._stats_finance(v_start, v_end, p_country_id, p_level_id, v_scoped_uid);
  elsif p_tab = 'team' then
    return public._stats_team(v_start, v_end, p_country_id, p_level_id, v_scoped_uid);
  elsif p_tab = 'visa_scholarships' then
    return public._stats_visa_scholarships(v_start, v_end, p_country_id, p_level_id, v_scoped_uid);
  else
    raise exception 'Invalid statistics tab: %', p_tab;
  end if;
end;
$$;

revoke all on function public._stats_overview(date, date, date, date, uuid, uuid, uuid) from public;
revoke all on function public._stats_applications(date, date, uuid, uuid, uuid) from public;
revoke all on function public._stats_documents(date, date, uuid, uuid, uuid) from public;
revoke all on function public._stats_finance(date, date, uuid, uuid, uuid) from public;
revoke all on function public._stats_team(date, date, uuid, uuid, uuid) from public;
revoke all on function public._stats_visa_scholarships(date, date, uuid, uuid, uuid) from public;
revoke all on function public.get_statistics_data(text, date, date, date, date, uuid, uuid, uuid) from public;

grant execute on function public._stats_overview(date, date, date, date, uuid, uuid, uuid) to authenticated;
grant execute on function public._stats_applications(date, date, uuid, uuid, uuid) to authenticated;
grant execute on function public._stats_documents(date, date, uuid, uuid, uuid) to authenticated;
grant execute on function public._stats_finance(date, date, uuid, uuid, uuid) to authenticated;
grant execute on function public._stats_team(date, date, uuid, uuid, uuid) to authenticated;
grant execute on function public._stats_visa_scholarships(date, date, uuid, uuid, uuid) to authenticated;
grant execute on function public.get_statistics_data(text, date, date, date, date, uuid, uuid, uuid) to authenticated;
