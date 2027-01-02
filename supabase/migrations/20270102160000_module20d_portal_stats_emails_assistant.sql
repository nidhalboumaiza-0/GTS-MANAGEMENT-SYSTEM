-- Module 20D: Student portal, dashboard/statistics, and assistant read-only training-centre RPCs.
-- Zero direct table access for students; portal_* RPCs stay parameterless and strictly allowlisted.
-- Never sends visa_notes, internal notes, source_urls, agency history, or visa risk warnings to portal.

-- ============================================================================
-- 1. STUDENT PORTAL PAYLOAD BUILDERS (read-only studyPath + institutionKind)
-- ============================================================================

create or replace function public._build_portal_home_payload(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_s record;
  v_missing jsonb;
  v_has_app boolean;
  v_has_accepted boolean;
  v_has_visa boolean;
begin
  select s.first_name, s.status, s.study_path, s.agency_id,
         c.code as country_code, c.name_fr as country_fr, c.name_en as country_en, c.name_ar as country_ar,
         l.code as level_code, l.name_fr as level_fr, l.name_en as level_en, l.name_ar as level_ar
  into v_s
  from public.students s
  join public.countries c on c.id = s.country_id
  join public.levels l on l.id = s.level_id
  where s.id = p_student_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', dt.code, 'nameFr', dt.name_fr, 'nameEn', dt.name_en, 'nameAr', dt.name_ar,
    'status', sd.status, 'fileKind', sf.kind,
    'rejectionReason', case when sd.status = 'rejected' and sd.rejection_visible_to_student then sd.rejection_reason else null end
  ) order by case when sd.status = 'rejected' then 0 else 1 end, dt.sort_order), '[]'::jsonb)
  into v_missing
  from public.student_documents sd
  join public.student_files sf on sf.id = sd.student_file_id
  join public.document_types dt on dt.id = sd.document_type_id
  where sd.student_id = p_student_id
    and sd.excluded_at is null
    and sd.is_required = true
    and sd.status in ('missing', 'rejected')
    and dt.is_sensitive = false;

  select exists(select 1 from public.applications where student_id = p_student_id) into v_has_app;
  select exists(select 1 from public.applications where student_id = p_student_id and status = 'accepted' and (not status_set_by_ai or status_confirmed_at is not null)) into v_has_accepted;
  select exists(select 1 from public.student_files where student_id = p_student_id and kind = 'visa') into v_has_visa;

  return jsonb_build_object(
    'firstName', v_s.first_name,
    'countryCode', v_s.country_code,
    'countryNameFr', v_s.country_fr,
    'countryNameEn', v_s.country_en,
    'countryNameAr', v_s.country_ar,
    'levelCode', v_s.level_code,
    'levelNameFr', v_s.level_fr,
    'levelNameEn', v_s.level_en,
    'levelNameAr', v_s.level_ar,
    'studyPath', coalesce(v_s.study_path, 'university'),
    'fileStatus', v_s.status,
    'progress', jsonb_build_object(
      'dossierDone', v_s.status = 'completed',
      'applicationsStarted', v_has_app,
      'responseReceived', v_has_accepted,
      'visaStarted', v_has_visa
    ),
    'missingDocs', v_missing,
    'agencyContactText', public._portal_text_setting_for_agency(v_s.agency_id, 'student_portal_contact_text')
  );
end;
$$;

revoke all on function public._build_portal_home_payload(uuid) from public, anon, authenticated;
grant execute on function public._build_portal_home_payload(uuid) to service_role;

create or replace function public._build_portal_applications_payload(p_student_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'applications', coalesce((
      select jsonb_agg(jsonb_build_object(
        'universityName', u.name,
        'institutionKind', case when u.kind = 'training_center' then 'training_center' else 'university' end,
        'city', u.city,
        'countryCode', c.code,
        'programName', up.name,
        'appliedOn', a.applied_on,
        'status', case
          when a.status_set_by_ai and a.status_confirmed_at is null and a.status in ('accepted', 'refused') then 'submitted'
          else a.status::text
        end,
        'awaitingAgencyConfirmation', (a.status_set_by_ai and a.status_confirmed_at is null and a.status in ('accepted', 'refused'))
      ) order by a.applied_on desc, a.created_at desc)
      from public.applications a
      join public.universities u on u.id = a.university_id
      join public.countries c on c.id = u.country_id
      left join public.university_programs up on up.id = a.program_id
      where a.student_id = p_student_id
    ), '[]'::jsonb)
  );
$$;

revoke all on function public._build_portal_applications_payload(uuid) from public, anon, authenticated;
grant execute on function public._build_portal_applications_payload(uuid) to service_role;

create or replace function public._build_portal_profile_payload(p_student_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'firstName', s.first_name,
    'lastName', s.last_name,
    'nameAr', s.name_ar,
    'email', s.email,
    'phone', s.phone,
    'address', s.address,
    'countryCode', c.code,
    'countryNameFr', c.name_fr,
    'countryNameEn', c.name_en,
    'countryNameAr', c.name_ar,
    'levelCode', l.code,
    'levelNameFr', l.name_fr,
    'levelNameEn', l.name_en,
    'levelNameAr', l.name_ar,
    'studyPath', coalesce(s.study_path, 'university'),
    'passportLast3', case when s.passport_number is not null and char_length(s.passport_number) >= 3 then right(s.passport_number, 3) else null end,
    'passportExpiry', s.passport_expiry,
    'agencyContactText', public._portal_text_setting_for_agency(s.agency_id, 'student_portal_contact_text')
  )
  from public.students s
  join public.countries c on c.id = s.country_id
  join public.levels l on l.id = s.level_id
  where s.id = p_student_id;
$$;

revoke all on function public._build_portal_profile_payload(uuid) from public, anon, authenticated;
grant execute on function public._build_portal_profile_payload(uuid) to service_role;

-- ============================================================================
-- 2. DASHBOARD RPC (students by study_path, pure universities vs centres)
-- ============================================================================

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
  v_by_study_path jsonb := '[]'::jsonb;
  v_by_month jsonb := '[]'::jsonb;
  v_by_employee jsonb := '[]'::jsonb;
  v_app_by_status jsonb := '[]'::jsonb;
  v_app_by_kind jsonb := '[]'::jsonb;
  v_app_by_university jsonb := '[]'::jsonb;
  v_app_by_training_centre jsonb := '[]'::jsonb;
  v_app_by_month jsonb := '[]'::jsonb;
  v_fields jsonb := '[]'::jsonb;
  v_fees_by_month jsonb := '[]'::jsonb;
  v_owed_by_currency jsonb := '[]'::jsonb;
  v_scholarships jsonb := '[]'::jsonb;
begin
  if not (select public.is_admin()) then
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

  select coalesce(jsonb_agg(jsonb_build_object('study_path', p.path, 'count', coalesce(cnt.c, 0)) order by p.ord asc), '[]'::jsonb)
  into v_by_study_path
  from (values ('university', 1), ('training_center', 2), ('both', 3)) as p(path, ord)
  left join (
    select coalesce(s.study_path, 'university') as path, count(*)::integer as c
    from public.students s
    group by 1
  ) cnt on cnt.path = p.path;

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

  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', k.kind,
    'applications_count', coalesce(cnt.app_c, 0),
    'accepted_count', coalesce(cnt.acc_c, 0),
    'refused_count', coalesce(cnt.ref_c, 0)
  ) order by k.ord asc), '[]'::jsonb)
  into v_app_by_kind
  from (values ('university', 1), ('training_center', 2)) as k(kind, ord)
  left join (
    select
      case when u.kind = 'training_center' then 'training_center' else 'university' end as kind,
      count(*)::integer as app_c,
      count(*) filter (where a.status = 'accepted')::integer as acc_c,
      count(*) filter (where a.status = 'refused')::integer as ref_c
    from public.applications a
    join public.universities u on u.id = a.university_id
    group by 1
  ) cnt on cnt.kind = k.kind;

  -- Strictly universities only (never counts training centres)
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
    where u.kind <> 'training_center'
    group by u.id, u.name, c.code
    order by applications_count desc, u.name asc
    limit 12
  ) t;

  -- Strictly training centres only
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.applications_count desc, t.centre_name asc), '[]'::jsonb)
  into v_app_by_training_centre
  from (
    select
      u.id as centre_id,
      u.name as centre_name,
      c.code as country_code,
      count(a.id)::integer as applications_count,
      count(distinct a.student_id)::integer as students_count
    from public.applications a
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    where u.kind = 'training_center'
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
    'by_study_path', v_by_study_path,
    'by_month', v_by_month,
    'by_employee', v_by_employee,
    'applications', jsonb_build_object(
      'by_status', v_app_by_status,
      'by_kind', v_app_by_kind,
      'by_university', v_app_by_university,
      'by_training_centre', v_app_by_training_centre,
      'by_month', v_app_by_month,
      'most_used_fields', v_fields,
      'fees_paid_by_month', v_fees_by_month,
      'owed_by_currency', v_owed_by_currency
    ),
    'scholarships', v_scholarships
  );
end;
$$;

revoke all on function public.get_admin_dashboard_data() from public, anon;
grant execute on function public.get_admin_dashboard_data() to authenticated;

-- ============================================================================
-- 3. STATISTICS RPCs (by_study_path, institution kind filter, top centres/domains)
-- ============================================================================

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
  v_by_study_path jsonb := '[]'::jsonb;
  v_funnel jsonb := '{}'::jsonb;
begin
  with scoped_students as (
    select s.id, s.country_id, s.level_id, s.desired_study_field_id, s.registered_on, s.status, s.completed_at, s.study_path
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

  select coalesce(jsonb_agg(jsonb_build_object('study_path', p.path, 'count', coalesce(cnt.c, 0)) order by p.ord asc), '[]'::jsonb)
  into v_by_study_path
  from (values ('university', 1), ('training_center', 2), ('both', 3)) as p(path, ord)
  left join (
    select coalesce(s.study_path, 'university') as path, count(*)::integer as c
    from public.students s
    where s.registered_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by 1
  ) cnt on cnt.path = p.path;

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
    'by_study_path', v_by_study_path,
    'funnel', v_funnel
  );
end;
$$;

drop function if exists public._stats_applications(date, date, uuid, uuid, uuid);

create or replace function public._stats_applications(
  p_start date,
  p_end date,
  p_country_id uuid,
  p_level_id uuid,
  p_assigned_to uuid,
  p_institution_kind text default 'all'
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_kind text := case when p_institution_kind in ('university', 'training_center') then p_institution_kind else 'all' end;
  v_summary jsonb;
  v_by_kind jsonb := '[]'::jsonb;
  v_by_country jsonb := '[]'::jsonb;
  v_top_universities jsonb := '[]'::jsonb;
  v_top_centres jsonb := '[]'::jsonb;
  v_top_domains jsonb := '[]'::jsonb;
  v_by_month jsonb := '[]'::jsonb;
begin
  with all_scoped as (
    select
      a.id, a.student_id, a.university_id, a.applied_on, a.status, a.decided_at,
      u.name as university_name,
      case when u.kind = 'training_center' then 'training_center' else 'university' end as inst_kind,
      u.country_id, c.code as country_code,
      c.name_fr, c.name_en, c.name_ar
    from public.applications a
    join public.students s on s.id = a.student_id
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    where a.applied_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
  ),
  filtered_apps as (
    select * from all_scoped
    where v_kind = 'all' or inst_kind = v_kind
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
  from filtered_apps;

  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', k.kind,
    'total_apps', coalesce(cnt.total_apps, 0),
    'accepted_count', coalesce(cnt.accepted_count, 0),
    'refused_count', coalesce(cnt.refused_count, 0),
    'decided_count', coalesce(cnt.decided_count, 0)
  ) order by k.ord asc), '[]'::jsonb)
  into v_by_kind
  from (values ('university', 1), ('training_center', 2)) as k(kind, ord)
  left join (
    select
      case when u.kind = 'training_center' then 'training_center' else 'university' end as kind,
      count(*)::integer as total_apps,
      count(*) filter (where a.status = 'accepted')::integer as accepted_count,
      count(*) filter (where a.status = 'refused')::integer as refused_count,
      count(*) filter (where a.status in ('accepted', 'refused'))::integer as decided_count
    from public.applications a
    join public.students s on s.id = a.student_id
    join public.universities u on u.id = a.university_id
    where a.applied_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by 1
  ) cnt on cnt.kind = k.kind;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.total_apps desc, t.name_en asc), '[]'::jsonb)
  into v_by_country
  from (
    select
      c.id, c.code, c.name_fr, c.name_en, c.name_ar,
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
      and (v_kind = 'all' or (case when u.kind = 'training_center' then 'training_center' else 'university' end) = v_kind)
    group by c.id, c.code, c.name_fr, c.name_en, c.name_ar
  ) t;

  -- Strictly universities only (never counts training centres)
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
      and u.kind <> 'training_center'
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by u.id, u.name, c.code
    order by total_apps desc, u.name asc
    limit 10
  ) t;

  -- Strictly training centres only
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.total_apps desc, t.centre_name asc), '[]'::jsonb)
  into v_top_centres
  from (
    select
      u.id as centre_id,
      u.name as centre_name,
      c.code as country_code,
      count(*)::integer as total_apps,
      count(*) filter (where a.status = 'accepted')::integer as accepted_count,
      count(*) filter (where a.status in ('accepted', 'refused'))::integer as decided_count
    from public.applications a
    join public.students s on s.id = a.student_id
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    where a.applied_on between p_start and p_end
      and u.kind = 'training_center'
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by u.id, u.name, c.code
    order by total_apps desc, u.name asc
    limit 10
  ) t;

  -- Top domains (study fields linked to training centres with applications)
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.total_apps desc, t.name_en asc), '[]'::jsonb)
  into v_top_domains
  from (
    select
      sf.id, sf.code, sf.name_fr, sf.name_en, sf.name_ar,
      count(distinct a.id)::integer as total_apps,
      count(distinct a.id) filter (where a.status = 'accepted')::integer as accepted_count
    from public.applications a
    join public.students s on s.id = a.student_id
    join public.universities u on u.id = a.university_id
    join public.university_study_fields usf on usf.university_id = u.id
    join public.study_fields sf on sf.id = usf.study_field_id
    where a.applied_on between p_start and p_end
      and u.kind = 'training_center'
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
    group by sf.id, sf.code, sf.name_fr, sf.name_en, sf.name_ar
    order by total_apps desc, sf.name_en asc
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
    join public.universities u on u.id = a.university_id
    where a.applied_on between p_start and p_end
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
      and (v_kind = 'all' or (case when u.kind = 'training_center' then 'training_center' else 'university' end) = v_kind)
    group by 1
    order by 1 asc
  ) t;

  return jsonb_build_object(
    'summary', v_summary,
    'by_kind', v_by_kind,
    'by_country', v_by_country,
    'top_universities', v_top_universities,
    'top_centres', v_top_centres,
    'top_domains', v_top_domains,
    'by_month', v_by_month
  );
end;
$$;

drop function if exists public.get_statistics_data(text, date, date, date, date, uuid, uuid, uuid);

create or replace function public.get_statistics_data(
  p_tab text default 'overview',
  p_start date default null,
  p_end date default null,
  p_prev_start date default null,
  p_prev_end date default null,
  p_country_id uuid default null,
  p_level_id uuid default null,
  p_assigned_to uuid default null,
  p_institution_kind text default 'all'
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_admin boolean := (select public.is_admin());
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_start date := coalesce(p_start, date_trunc('month', (now() at time zone 'Africa/Tunis')::date)::date);
  v_end date := coalesce(p_end, v_today);
  v_scoped_uid uuid := case when v_is_admin then p_assigned_to else v_uid end;
begin
  if v_uid is null or not (select public.is_active_staff()) then
    raise exception 'Forbidden';
  end if;

  if p_tab = 'overview' then
    return public._stats_overview(v_start, v_end, p_prev_start, p_prev_end, p_country_id, p_level_id, v_scoped_uid);
  elsif p_tab = 'applications' then
    return public._stats_applications(v_start, v_end, p_country_id, p_level_id, v_scoped_uid, p_institution_kind);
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

revoke all on function public._stats_overview(date, date, date, date, uuid, uuid, uuid) from public, anon;
revoke all on function public._stats_applications(date, date, uuid, uuid, uuid, text) from public, anon;
revoke all on function public.get_statistics_data(text, date, date, date, date, uuid, uuid, uuid, text) from public, anon;

grant execute on function public._stats_overview(date, date, date, date, uuid, uuid, uuid) to authenticated;
grant execute on function public._stats_applications(date, date, uuid, uuid, uuid, text) to authenticated;
grant execute on function public.get_statistics_data(text, date, date, date, date, uuid, uuid, uuid, text) to authenticated;

-- ============================================================================
-- 4. ASSISTANT READ-ONLY TRAINING-CENTRE RPCs (max 8 rows, concise safe fields)
-- ============================================================================

create or replace function public.search_training_centres_for_assistant(
  p_country_code text default null,
  p_field_code text default null,
  p_student_visa text default null,
  p_accepts_non_eu text default null,
  p_ownership text default null,
  p_apprenticeship boolean default null,
  p_teaching_language text default null,
  p_query text default null,
  p_limit integer default 8
)
returns table (
  id uuid,
  name text,
  city text,
  country_code text,
  country_name_fr text,
  ownership text,
  student_visa text,
  accepts_non_eu text,
  state_recognised boolean,
  minimum_diploma text,
  language_level text,
  website_url text,
  matching_programs jsonb,
  agency_total bigint,
  agency_accepted bigint,
  agency_refused bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    u.id,
    u.name,
    u.city,
    c.code as country_code,
    c.name_fr as country_name_fr,
    tcd.ownership,
    tcd.student_visa,
    tcd.accepts_non_eu,
    tcd.state_recognised,
    tcd.minimum_diploma,
    tcd.language_level,
    u.website_url,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', p.name,
        'diplomaName', p.diploma_name,
        'teachingLanguage', p.teaching_language,
        'durationMonths', p.duration_months,
        'isApprenticeship', p.is_apprenticeship,
        'tuitionText', p.tuition_text
      ))
      from (
        select up.name, up.diploma_name, up.teaching_language, up.duration_months, up.is_apprenticeship, up.tuition_text
        from public.university_programs up
        where up.university_id = u.id
          and up.is_active = true
          and (p_apprenticeship is null or up.is_apprenticeship = p_apprenticeship)
        order by up.name
        limit 4
      ) p
    ), '[]'::jsonb) as matching_programs,
    (select count(*) from public.applications a where a.university_id = u.id) as agency_total,
    (select count(*) from public.applications a where a.university_id = u.id and a.status = 'accepted') as agency_accepted,
    (select count(*) from public.applications a where a.university_id = u.id and a.status = 'refused') as agency_refused
  from public.universities u
  join public.countries c on c.id = u.country_id
  join public.training_center_details tcd on tcd.university_id = u.id
  where u.is_active = true
    and u.kind = 'training_center'
    and (p_country_code is null or c.code = lower(btrim(p_country_code)))
    and (p_student_visa is null or tcd.student_visa = lower(btrim(p_student_visa)))
    and (p_accepts_non_eu is null or tcd.accepts_non_eu = lower(btrim(p_accepts_non_eu)))
    and (p_ownership is null or tcd.ownership = lower(btrim(p_ownership)))
    and (p_teaching_language is null or exists (
      select 1 from unnest(coalesce(u.teaching_languages, '{}')) tl
      where lower(tl) like '%' || lower(btrim(p_teaching_language)) || '%'
    ))
    and (p_query is null or u.name ilike '%' || btrim(p_query) || '%'
      or coalesce(u.city, '') ilike '%' || btrim(p_query) || '%'
      or u.search_text like '%' || public.normalize_search_text(p_query) || '%'
      or exists (
        select 1 from public.university_programs up
        where up.university_id = u.id and up.is_active = true and up.name ilike '%' || btrim(p_query) || '%'
      ))
    and (p_field_code is null or exists (
      select 1 from public.university_study_fields usf
      join public.study_fields sf on sf.id = usf.study_field_id
      where usf.university_id = u.id and sf.code = lower(btrim(p_field_code))
    ))
    and (p_apprenticeship is null or exists (
      select 1 from public.university_programs up
      where up.university_id = u.id and up.is_active = true and up.is_apprenticeship = p_apprenticeship
    ))
  order by
    case tcd.student_visa when 'yes' then 0 when 'unclear' then 1 else 2 end,
    u.name asc
  limit greatest(1, least(coalesce(p_limit, 8), 8));
$$;

revoke all on function public.search_training_centres_for_assistant(text, text, text, text, text, boolean, text, text, integer) from public, anon;
grant execute on function public.search_training_centres_for_assistant(text, text, text, text, text, boolean, text, text, integer) to authenticated;
