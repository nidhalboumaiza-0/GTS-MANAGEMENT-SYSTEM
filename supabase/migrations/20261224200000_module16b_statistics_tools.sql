-- Module 16B: Refusal reason columns and SQL statistics functions for the assistant (security invoker)

-- 1. Refusal reasons on emails and applications (null when email does not state a reason)
alter table public.emails
  add column if not exists refusal_reason_category text
    check (refusal_reason_category is null or refusal_reason_category in (
      'grades', 'missing_documents', 'language_level', 'deadline_missed', 'quota', 'other'
    )),
  add column if not exists refusal_reason text;

alter table public.applications
  add column if not exists refusal_reason_category text
    check (refusal_reason_category is null or refusal_reason_category in (
      'grades', 'missing_documents', 'language_level', 'deadline_missed', 'quota', 'other'
    )),
  add column if not exists refusal_reason text;

create index if not exists idx_emails_refusal_reason_category
  on public.emails (refusal_reason_category)
  where refusal_reason_category is not null;

create index if not exists idx_applications_refusal_reason_category
  on public.applications (refusal_reason_category)
  where refusal_reason_category is not null;

-- 2. agency_stats (group_by: university | country | field | level | month | employee)
create or replace function public.assistant_agency_stats(
  p_group_by text default 'country',
  p_country_code text default null,
  p_field_code text default null,
  p_level_code text default null,
  p_from date default null,
  p_to date default null,
  p_status text default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_group text := case when p_group_by in ('university', 'country', 'field', 'level', 'month', 'employee') then p_group_by else 'country' end;
  v_total int := 0;
  v_accepted int := 0;
  v_refused int := 0;
  v_groups jsonb := '[]'::jsonb;
begin
  if not (select public.is_active_staff()) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  with filtered as (
    select
      a.id,
      a.status,
      a.applied_on,
      a.decided_at,
      case
        when v_group = 'university' then u.id::text
        when v_group = 'country' then c.code
        when v_group = 'field' then coalesce(sf.code, 'unspecified')
        when v_group = 'level' then l.code
        when v_group = 'month' then to_char(a.applied_on, 'YYYY-MM')
        else coalesce(p.id::text, 'unassigned')
      end as grp_key,
      case
        when v_group = 'university' then u.name
        when v_group = 'country' then c.name_fr
        when v_group = 'field' then coalesce(sf.name_fr, 'Non précisé')
        when v_group = 'level' then l.name_fr
        when v_group = 'month' then to_char(a.applied_on, 'YYYY-MM')
        else coalesce(p.full_name, 'Non assigné')
      end as grp_label
    from public.applications a
    join public.students s on s.id = a.student_id
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    join public.levels l on l.id = s.level_id
    left join public.university_programs up on up.id = a.program_id
    left join public.study_fields sf on sf.id = coalesce(up.study_field_id, s.desired_study_field_id)
    left join public.profiles p on p.id = s.assigned_to
    where (p_country_code is null or c.code = lower(p_country_code))
      and (p_field_code is null or sf.code = lower(p_field_code))
      and (p_level_code is null or l.code = lower(p_level_code))
      and (p_from is null or a.applied_on >= p_from)
      and (p_to is null or a.applied_on <= p_to)
      and (p_status is null or a.status = lower(p_status))
  ),
  grouped as (
    select
      grp_key,
      grp_label,
      count(*)::int as applications,
      count(*) filter (where status = 'accepted')::int as accepted,
      count(*) filter (where status = 'refused')::int as refused,
      count(*) filter (where status in ('preparing', 'submitted'))::int as pending,
      count(*) filter (where status = 'withdrawn')::int as withdrawn,
      round(
        avg(greatest(0, (decided_at at time zone 'Africa/Tunis')::date - applied_on))
          filter (where status in ('accepted', 'refused') and decided_at is not null),
        1
      ) as avg_days_to_decision
    from filtered
    group by grp_key, grp_label
    order by count(*) desc, grp_label asc
    limit 50
  )
  select
    (select count(*)::int from filtered),
    (select count(*) filter (where status = 'accepted')::int from filtered),
    (select count(*) filter (where status = 'refused')::int from filtered),
    coalesce(
      (select jsonb_agg(jsonb_build_object(
        'key', g.grp_key,
        'label', g.grp_label,
        'applications', g.applications,
        'accepted', g.accepted,
        'refused', g.refused,
        'pending', g.pending,
        'withdrawn', g.withdrawn,
        'acceptance_rate', case when (g.accepted + g.refused) > 0 then round(g.accepted::numeric / (g.accepted + g.refused)::numeric, 4) else null end,
        'avg_days_to_decision', g.avg_days_to_decision,
        'n', g.applications,
        'too_small', g.applications < 5
      )) from grouped g),
      '[]'::jsonb
    )
  into v_total, v_accepted, v_refused, v_groups;

  return jsonb_build_object(
    'group_by', v_group,
    'n', v_total,
    'too_small', v_total < 5,
    'accepted', v_accepted,
    'refused', v_refused,
    'acceptance_rate', case when (v_accepted + v_refused) > 0 then round(v_accepted::numeric / (v_accepted + v_refused)::numeric, 4) else null end,
    'groups', v_groups
  );
end;
$$;

-- 3. student_history(student_id)
create or replace function public.assistant_student_history(p_student_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_student jsonb;
  v_apps jsonb := '[]'::jsonb;
  v_app_count int := 0;
  v_docs jsonb := '[]'::jsonb;
  v_lang jsonb := '[]'::jsonb;
begin
  if not (select public.is_active_staff()) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  select jsonb_build_object(
    'id', s.id,
    'status', s.status,
    'country_code', c.code,
    'level_code', l.code,
    'field_code', sf.code,
    'registered_on', s.registered_on
  )
  into v_student
  from public.students s
  join public.countries c on c.id = s.country_id
  join public.levels l on l.id = s.level_id
  left join public.study_fields sf on sf.id = s.desired_study_field_id
  where s.id = p_student_id;

  if v_student is null then
    return jsonb_build_object('found', false, 'n', 0, 'too_small', true);
  end if;

  with app_rows as (
    select
      a.id,
      a.status,
      a.applied_on,
      a.decided_at,
      u.name as university_name,
      c.code as country_code,
      up.name as program_name,
      coalesce(a.refusal_reason_category, ref_e.refusal_reason_category) as refusal_reason_category,
      coalesce(a.refusal_reason, ref_e.refusal_reason) as refusal_reason
    from public.applications a
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    left join public.university_programs up on up.id = a.program_id
    left join lateral (
      select e.refusal_reason_category, e.refusal_reason
      from public.emails e
      where e.application_id = a.id
        and e.student_id = a.student_id
        and e.is_restricted = false
        and e.category = 'refusal'
      order by e.received_at desc
      limit 1
    ) ref_e on a.status = 'refused'
    where a.student_id = p_student_id
    order by a.applied_on desc, a.created_at desc
  )
  select
    count(*)::int,
    coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'university_name', r.university_name,
      'country_code', r.country_code,
      'program_name', r.program_name,
      'status', r.status,
      'applied_on', r.applied_on,
      'decided_at', r.decided_at,
      'refusal_reason_category', r.refusal_reason_category,
      'refusal_reason', r.refusal_reason
    )), '[]'::jsonb)
  into v_app_count, v_apps
  from app_rows r;

  -- Strictly non-sensitive documents only (Rule 22)
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', dt.code,
    'label', dt.name_fr,
    'status', sd.status,
    'year_label', sd.year_label
  ) order by dt.code, sd.year_label nulls last), '[]'::jsonb)
  into v_docs
  from public.student_documents sd
  join public.document_types dt on dt.id = sd.document_type_id
  where sd.student_id = p_student_id
    and dt.is_sensitive = false;

  select coalesce(jsonb_agg(jsonb_build_object(
    'status', sd.status,
    'year_label', sd.year_label,
    'detected_level', (regexp_match(upper(coalesce(sd.note, '')), '\m([ABC][12])\M'))[1]
  ) order by sd.updated_at desc), '[]'::jsonb)
  into v_lang
  from public.student_documents sd
  join public.document_types dt on dt.id = sd.document_type_id
  where sd.student_id = p_student_id
    and dt.is_sensitive = false
    and dt.code = 'language_certificate';

  return jsonb_build_object(
    'found', true,
    'student', v_student,
    'applications', v_apps,
    'documents', v_docs,
    'language_certificates', v_lang,
    'n', v_app_count,
    'too_small', v_app_count < 5
  );
end;
$$;

-- 4. similar_cases(student_id) — NO names or personal identifiers, only student ids & outcomes
create or replace function public.assistant_similar_cases(
  p_student_id uuid,
  p_limit int default 20
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_country_id uuid;
  v_level_id uuid;
  v_field_id uuid;
  v_country_code text;
  v_level_code text;
  v_field_code text;
  v_cap int := least(50, greatest(1, coalesce(p_limit, 20)));
  v_student_count int := 0;
  v_app_count int := 0;
  v_accepted int := 0;
  v_refused int := 0;
  v_pending int := 0;
  v_withdrawn int := 0;
  v_cases jsonb := '[]'::jsonb;
begin
  if not (select public.is_active_staff()) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  select s.country_id, s.level_id, s.desired_study_field_id, c.code, l.code, sf.code
  into v_country_id, v_level_id, v_field_id, v_country_code, v_level_code, v_field_code
  from public.students s
  join public.countries c on c.id = s.country_id
  join public.levels l on l.id = s.level_id
  left join public.study_fields sf on sf.id = s.desired_study_field_id
  where s.id = p_student_id;

  if v_country_id is null then
    return jsonb_build_object('found', false, 'n', 0, 'too_small', true);
  end if;

  with peers as (
    select s.id, s.status
    from public.students s
    where s.id <> p_student_id
      and s.country_id = v_country_id
      and s.level_id = v_level_id
      and (v_field_id is null or s.desired_study_field_id = v_field_id)
  ),
  peer_apps as (
    select
      a.student_id,
      a.status,
      a.applied_on,
      a.decided_at,
      u.name as university_name,
      coalesce(a.refusal_reason_category, ref_e.refusal_reason_category) as refusal_reason_category
    from public.applications a
    join peers p on p.id = a.student_id
    join public.universities u on u.id = a.university_id
    left join lateral (
      select e.refusal_reason_category
      from public.emails e
      where e.application_id = a.id
        and e.student_id = a.student_id
        and e.is_restricted = false
        and e.category = 'refusal'
      order by e.received_at desc
      limit 1
    ) ref_e on a.status = 'refused'
  ),
  limited_cases as (
    select
      p.id as student_id,
      p.status,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'university_name', pa.university_name,
          'status', pa.status,
          'applied_on', pa.applied_on,
          'decided_at', pa.decided_at,
          'refusal_reason_category', pa.refusal_reason_category
        ) order by pa.applied_on desc)
        from peer_apps pa where pa.student_id = p.id
      ), '[]'::jsonb) as outcomes
    from peers p
    order by p.id
    limit v_cap
  )
  select
    (select count(*)::int from peers),
    (select count(*)::int from peer_apps),
    (select count(*) filter (where status = 'accepted')::int from peer_apps),
    (select count(*) filter (where status = 'refused')::int from peer_apps),
    (select count(*) filter (where status in ('preparing', 'submitted'))::int from peer_apps),
    (select count(*) filter (where status = 'withdrawn')::int from peer_apps),
    coalesce((select jsonb_agg(jsonb_build_object(
      'student_id', lc.student_id,
      'status', lc.status,
      'outcomes', lc.outcomes
    )) from limited_cases lc), '[]'::jsonb)
  into v_student_count, v_app_count, v_accepted, v_refused, v_pending, v_withdrawn, v_cases;

  return jsonb_build_object(
    'found', true,
    'criteria', jsonb_build_object('country_code', v_country_code, 'level_code', v_level_code, 'field_code', v_field_code),
    'student_count', v_student_count,
    'n', v_app_count,
    'too_small', v_app_count < 5,
    'summary', jsonb_build_object(
      'accepted', v_accepted,
      'refused', v_refused,
      'pending', v_pending,
      'withdrawn', v_withdrawn,
      'acceptance_rate', case when (v_accepted + v_refused) > 0 then round(v_accepted::numeric / (v_accepted + v_refused)::numeric, 4) else null end
    ),
    'cases', v_cases
  );
end;
$$;

-- 5. refusal_patterns(filters)
create or replace function public.assistant_refusal_patterns(
  p_country_code text default null,
  p_university_id uuid default null,
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_total int := 0;
  v_unstated int := 0;
  v_by_reason jsonb := '[]'::jsonb;
  v_by_uni jsonb := '[]'::jsonb;
  v_by_country jsonb := '[]'::jsonb;
begin
  if not (select public.is_active_staff()) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  with refused as (
    select
      a.id,
      a.university_id,
      u.name as university_name,
      c.code as country_code,
      c.name_fr as country_name,
      coalesce(a.refusal_reason_category, ref_e.refusal_reason_category) as reason_category
    from public.applications a
    join public.universities u on u.id = a.university_id
    join public.countries c on c.id = u.country_id
    left join lateral (
      select e.refusal_reason_category
      from public.emails e
      where e.application_id = a.id
        and e.student_id = a.student_id
        and e.is_restricted = false
        and e.category = 'refusal'
      order by e.received_at desc
      limit 1
    ) ref_e on true
    where a.status = 'refused'
      and (p_country_code is null or c.code = lower(p_country_code))
      and (p_university_id is null or a.university_id = p_university_id)
      and (p_from is null or a.applied_on >= p_from)
      and (p_to is null or a.applied_on <= p_to)
  ),
  reason_agg as (
    select coalesce(reason_category, 'unstated') as reason_category, count(*)::int as cnt
    from refused
    group by coalesce(reason_category, 'unstated')
    order by count(*) desc, reason_category asc
  ),
  uni_agg as (
    select
      r.university_id,
      r.university_name,
      r.country_code,
      count(*)::int as total_refusals,
      count(*) filter (where r.reason_category is null)::int as unstated_count,
      (select coalesce(r2.reason_category, 'unstated') from refused r2 where r2.university_id = r.university_id group by coalesce(r2.reason_category, 'unstated') order by count(*) desc limit 1) as top_reason
    from refused r
    group by r.university_id, r.university_name, r.country_code
    order by count(*) desc, r.university_name asc
    limit 20
  ),
  country_agg as (
    select
      r.country_code,
      r.country_name,
      count(*)::int as total_refusals,
      count(*) filter (where r.reason_category is null)::int as unstated_count,
      (select coalesce(r2.reason_category, 'unstated') from refused r2 where r2.country_code = r.country_code group by coalesce(r2.reason_category, 'unstated') order by count(*) desc limit 1) as top_reason
    from refused r
    group by r.country_code, r.country_name
    order by count(*) desc, r.country_name asc
    limit 20
  )
  select
    (select count(*)::int from refused),
    (select count(*) filter (where reason_category is null)::int from refused),
    coalesce((select jsonb_agg(jsonb_build_object(
      'reason_category', ra.reason_category,
      'count', ra.cnt,
      'share', case when (select count(*) from refused) > 0 then round(ra.cnt::numeric / (select count(*) from refused)::numeric, 4) else null end
    )) from reason_agg ra), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object(
      'university_id', ua.university_id,
      'university_name', ua.university_name,
      'country_code', ua.country_code,
      'total_refusals', ua.total_refusals,
      'unstated_count', ua.unstated_count,
      'top_reason', ua.top_reason,
      'n', ua.total_refusals,
      'too_small', ua.total_refusals < 5
    )) from uni_agg ua), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object(
      'country_code', ca.country_code,
      'country_name', ca.country_name,
      'total_refusals', ca.total_refusals,
      'unstated_count', ca.unstated_count,
      'top_reason', ca.top_reason,
      'n', ca.total_refusals,
      'too_small', ca.total_refusals < 5
    )) from country_agg ca), '[]'::jsonb)
  into v_total, v_unstated, v_by_reason, v_by_uni, v_by_country;

  return jsonb_build_object(
    'n', v_total,
    'too_small', v_total < 5,
    'unstated_count', v_unstated,
    'by_reason', v_by_reason,
    'by_university', v_by_uni,
    'by_country', v_by_country
  );
end;
$$;

-- 6. Grants (authenticated only; never public/anon)
revoke all on function public.assistant_agency_stats(text, text, text, text, date, date, text) from public, anon;
grant execute on function public.assistant_agency_stats(text, text, text, text, date, date, text) to authenticated;

revoke all on function public.assistant_student_history(uuid) from public, anon;
grant execute on function public.assistant_student_history(uuid) to authenticated;

revoke all on function public.assistant_similar_cases(uuid, int) from public, anon;
grant execute on function public.assistant_similar_cases(uuid, int) to authenticated;

revoke all on function public.assistant_refusal_patterns(text, uuid, date, date) from public, anon;
grant execute on function public.assistant_refusal_patterns(text, uuid, date, date) to authenticated;
