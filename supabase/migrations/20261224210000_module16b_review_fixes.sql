-- Part A (Module 16B review fixes):
-- A2: bidirectional word-subset matching in match_students_by_name (Latin & Arabic)
-- A3: decided, rate_too_small, and status-filter null acceptance_rate in assistant_agency_stats & assistant_similar_cases
-- A4: student_notes.last_failed_activity_at + preserve ALL human items in save_student_notes_ai_merge

-- A2: Bidirectional word-set matching (all >=2-char words of shorter name in longer name, min 2 words)
create or replace function public.match_students_by_name(
  p_name text,
  p_limit integer default 20
)
returns table (
  id uuid,
  first_name text,
  last_name text,
  name_ar text,
  passport_number text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_norm text := public.normalize_search_text(p_name);
  v_tokens text[];
begin
  if length(coalesce(v_norm, '')) < 3 then
    return;
  end if;

  v_tokens := array(
    select distinct t from unnest(string_to_array(v_norm, ' ')) as t
     where length(t) >= 2
  );

  return query
  with cand as (
    select
      s.id,
      s.first_name,
      s.last_name,
      s.name_ar,
      s.passport_number,
      s.search_text,
      public.normalize_search_text(concat_ws(' ', s.first_name, s.last_name)) as lat_norm,
      public.normalize_search_text(s.name_ar) as ar_norm,
      array(
        select distinct t from unnest(string_to_array(public.normalize_search_text(concat_ws(' ', s.first_name, s.last_name)), ' ')) as t
         where length(t) >= 2
      ) as lat_tokens,
      array(
        select distinct t from unnest(string_to_array(public.normalize_search_text(coalesce(s.name_ar, '')), ' ')) as t
         where length(t) >= 2
      ) as ar_tokens
    from public.students s
  )
  select c.id, c.first_name, c.last_name, c.name_ar, c.passport_number
    from cand c
   where (
     c.search_text like '%' || v_norm || '%'
     or (
       coalesce(array_length(v_tokens, 1), 0) >= 2
       and (
         v_tokens <@ c.lat_tokens
         or (coalesce(array_length(c.lat_tokens, 1), 0) >= 2 and c.lat_tokens <@ v_tokens)
         or v_tokens <@ c.ar_tokens
         or (coalesce(array_length(c.ar_tokens, 1), 0) >= 2 and c.ar_tokens <@ v_tokens)
       )
     )
     or (
       coalesce(array_length(v_tokens, 1), 0) >= 1
       and not exists (
         select 1 from unnest(v_tokens) as tok
          where c.search_text not like '%' || tok || '%'
       )
     )
     or extensions.similarity(c.lat_norm, v_norm) >= 0.45
     or (c.ar_norm is not null and c.ar_norm <> '' and extensions.similarity(c.ar_norm, v_norm) >= 0.45)
   )
   order by greatest(
     extensions.similarity(c.lat_norm, v_norm),
     case when c.ar_norm is not null and c.ar_norm <> '' then extensions.similarity(c.ar_norm, v_norm) else 0 end
   ) desc
   limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

revoke all on function public.match_students_by_name(text, integer) from public, anon, authenticated;
grant execute on function public.match_students_by_name(text, integer) to service_role;

-- A3: agency_stats with decided, rate_too_small, and null acceptance_rate when p_status is set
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
  v_decided int := 0;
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
        'decided', g.accepted + g.refused,
        'pending', g.pending,
        'withdrawn', g.withdrawn,
        'acceptance_rate', case when p_status is not null then null when (g.accepted + g.refused) > 0 then round(g.accepted::numeric / (g.accepted + g.refused)::numeric, 4) else null end,
        'rate_too_small', (g.accepted + g.refused) < 5,
        'avg_days_to_decision', g.avg_days_to_decision,
        'n', g.applications,
        'too_small', g.applications < 5
      )) from grouped g),
      '[]'::jsonb
    )
  into v_total, v_accepted, v_refused, v_groups;

  v_decided := v_accepted + v_refused;

  return jsonb_build_object(
    'group_by', v_group,
    'n', v_total,
    'too_small', v_total < 5,
    'accepted', v_accepted,
    'refused', v_refused,
    'decided', v_decided,
    'rate_too_small', v_decided < 5,
    'acceptance_rate', case when p_status is not null then null when v_decided > 0 then round(v_accepted::numeric / v_decided::numeric, 4) else null end,
    'groups', v_groups
  );
end;
$$;

-- A3: similar_cases with decided and rate_too_small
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
  v_decided int := 0;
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

  v_decided := v_accepted + v_refused;

  return jsonb_build_object(
    'found', true,
    'criteria', jsonb_build_object('country_code', v_country_code, 'level_code', v_level_code, 'field_code', v_field_code),
    'student_count', v_student_count,
    'n', v_app_count,
    'too_small', v_app_count < 5,
    'summary', jsonb_build_object(
      'accepted', v_accepted,
      'refused', v_refused,
      'decided', v_decided,
      'rate_too_small', v_decided < 5,
      'pending', v_pending,
      'withdrawn', v_withdrawn,
      'acceptance_rate', case when v_decided > 0 then round(v_accepted::numeric / v_decided::numeric, 4) else null end
    ),
    'cases', v_cases
  );
end;
$$;

-- A4: Track which activity a failed notes build attempt was for; never truncate human items
alter table public.student_notes
  add column if not exists last_failed_activity_at timestamptz;

create or replace function public.save_student_notes_ai_merge(
  p_student_id uuid,
  p_ai_items jsonb,
  p_last_email_received_at timestamptz,
  p_last_email_activity_at timestamptz
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing jsonb;
  v_human jsonb;
  v_ai jsonb := coalesce(p_ai_items, '[]'::jsonb);
  v_ai_cap int;
  v_merged jsonb;
begin
  insert into public.student_notes (student_id, items)
  values (p_student_id, '[]'::jsonb)
  on conflict (student_id) do nothing;

  select items into v_existing
    from public.student_notes
   where student_id = p_student_id
   for update;

  select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_human
    from jsonb_array_elements(coalesce(v_existing, '[]'::jsonb)) as elem
   where coalesce((elem->>'edited_by_human')::boolean, false);

  -- Never cut human items: 40-item cap applies ONLY to AI items
  v_ai_cap := greatest(0, 40 - jsonb_array_length(v_human));

  select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_merged
    from (
      select elem from jsonb_array_elements(v_human) as elem
      union all
      (select elem from jsonb_array_elements(v_ai) as elem limit v_ai_cap)
    ) s;

  update public.student_notes
     set items = v_merged,
         last_built_at = now(),
         last_email_received_at = p_last_email_received_at,
         last_email_activity_at = p_last_email_activity_at,
         last_failed_activity_at = null,
         build_attempts = 0,
         last_error = null,
         updated_at = now()
   where student_id = p_student_id;

  return jsonb_array_length(v_merged);
end;
$$;

revoke all on function public.save_student_notes_ai_merge(uuid, jsonb, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.save_student_notes_ai_merge(uuid, jsonb, timestamptz, timestamptz) to service_role;

-- A4: Service-role helper to record a failed notes attempt without touching items
create or replace function public.record_student_notes_failure(
  p_student_id uuid,
  p_attempts integer,
  p_error text,
  p_failed_activity_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.student_notes (student_id, items, build_attempts, last_error, last_failed_activity_at)
  values (p_student_id, '[]'::jsonb, greatest(1, coalesce(p_attempts, 1)), p_error, p_failed_activity_at)
  on conflict (student_id) do update
    set build_attempts = excluded.build_attempts,
        last_error = excluded.last_error,
        last_failed_activity_at = excluded.last_failed_activity_at,
        updated_at = now();
end;
$$;

revoke all on function public.record_student_notes_failure(uuid, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_student_notes_failure(uuid, integer, text, timestamptz) to service_role;
