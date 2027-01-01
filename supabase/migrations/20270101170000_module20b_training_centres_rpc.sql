-- Module 20B: Training centres Explorer indexes and DB-side search/home RPCs.
-- RLS is enforced via security invoker; zero client-side full-table loading.

-- 1. Targeted indexes for country lists, filters, and programme search
create index if not exists idx_universities_tc_country_active
  on public.universities (country_id, name)
  where kind = 'training_center' and is_active = true;

create index if not exists idx_training_center_details_filters
  on public.training_center_details (student_visa, accepts_non_eu, ownership);

create index if not exists idx_university_programs_univ_apprenticeship
  on public.university_programs (university_id, is_apprenticeship)
  where is_active = true;

create index if not exists idx_university_programs_name_trgm
  on public.university_programs using gin (name extensions.gin_trgm_ops);

-- 2. Home summary RPC: counts per active country (total, student_visa='yes', top 4 fields)
create or replace function public.get_training_centres_home()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with tc as (
    select u.id, u.country_id, coalesce(d.student_visa, 'unclear') as student_visa
    from public.universities u
    left join public.training_center_details d on d.university_id = u.id
    where u.kind = 'training_center'
      and u.is_active = true
  ),
  country_counts as (
    select
      country_id,
      count(*)::int as total_count,
      count(*) filter (where student_visa = 'yes')::int as visa_yes_count
    from tc
    group by country_id
  ),
  field_counts as (
    select
      tc.country_id,
      usf.study_field_id,
      count(*)::int as cnt,
      row_number() over (partition by tc.country_id order by count(*) desc, sf.code asc) as rn
    from tc
    join public.university_study_fields usf on usf.university_id = tc.id
    join public.study_fields sf on sf.id = usf.study_field_id and sf.is_active = true
    group by tc.country_id, usf.study_field_id, sf.code
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'country_id', c.id,
      'code', c.code,
      'name_fr', c.name_fr,
      'name_en', c.name_en,
      'name_ar', c.name_ar,
      'centre_count', coalesce(cc.total_count, 0),
      'visa_yes_count', coalesce(cc.visa_yes_count, 0),
      'top_fields', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', sf.id,
            'code', sf.code,
            'name_fr', sf.name_fr,
            'name_en', sf.name_en,
            'name_ar', sf.name_ar,
            'count', fc.cnt
          )
          order by fc.cnt desc, sf.code asc
        )
        from field_counts fc
        join public.study_fields sf on sf.id = fc.study_field_id
        where fc.country_id = c.id and fc.rn <= 4
      ), '[]'::jsonb)
    )
    order by c.sort_order asc, c.name_en asc
  ), '[]'::jsonb)
  from public.countries c
  left join country_counts cc on cc.country_id = c.id
  where c.is_active = true;
$$;

revoke all on function public.get_training_centres_home() from public, anon;
grant execute on function public.get_training_centres_home() to authenticated, service_role;

-- 3. Filtered, sorted, paginated search RPC (default: visa yes -> unclear -> no, then name)
create or replace function public.search_training_centres(
  p_country_code text default null,
  p_field_code text default null,
  p_city_or_region text default null,
  p_teaching_lang text default null,
  p_student_visa text default null,
  p_accepts_non_eu text default null,
  p_ownership text default null,
  p_apprenticeship boolean default null,
  p_q text default null,
  p_show_inactive boolean default false,
  p_page integer default 1,
  p_page_size integer default 24
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      greatest(1, coalesce(p_page, 1)) as page_num,
      greatest(1, least(coalesce(p_page_size, 24), 48)) as page_sz,
      nullif(lower(btrim(p_country_code)), '') as country_code,
      nullif(lower(btrim(p_field_code)), '') as field_code,
      nullif(btrim(p_city_or_region), '') as loc,
      nullif(lower(btrim(p_teaching_lang)), '') as lang,
      nullif(lower(btrim(p_student_visa)), '') as visa,
      nullif(lower(btrim(p_accepts_non_eu)), '') as non_eu,
      nullif(lower(btrim(p_ownership)), '') as owner_type,
      nullif(btrim(p_q), '') as raw_q,
      nullif(public.normalize_search_text(p_q), '') as norm_q
  ),
  filtered as (
    select
      u.id,
      u.name,
      u.country_id,
      c.code as country_code,
      c.name_fr as country_name_fr,
      c.name_en as country_name_en,
      c.name_ar as country_name_ar,
      u.city,
      u.region,
      u.website_url,
      u.teaching_languages,
      u.is_active,
      coalesce(d.ownership, '') as ownership,
      coalesce(d.student_visa, 'unclear') as student_visa,
      coalesce(d.accepts_non_eu, 'unclear') as accepts_non_eu,
      d.state_recognised,
      d.name_en,
      case coalesce(d.student_visa, 'unclear')
        when 'yes' then 1
        when 'unclear' then 2
        else 3
      end as visa_rank,
      exists (
        select 1 from public.university_programs up
        where up.university_id = u.id and up.is_active = true and up.is_apprenticeship = true
      ) as has_apprenticeship,
      (
        select count(*)::int from public.university_programs up
        where up.university_id = u.id and up.is_active = true
      ) as programmes_count
    from public.universities u
    join public.countries c on c.id = u.country_id
    left join public.training_center_details d on d.university_id = u.id
    cross join params p
    where u.kind = 'training_center'
      and (coalesce(p_show_inactive, false) or u.is_active = true)
      and (p.country_code is null or c.code = p.country_code)
      and (p.loc is null or u.city = p.loc or u.region = p.loc)
      and (p.lang is null or u.teaching_languages @> array[p.lang]::text[])
      and (p.visa is null or coalesce(d.student_visa, 'unclear') = p.visa)
      and (p.non_eu is null or coalesce(d.accepts_non_eu, 'unclear') = p.non_eu)
      and (p.owner_type is null or d.ownership = p.owner_type)
      and (p_apprenticeship is null or exists (
        select 1 from public.university_programs up
        where up.university_id = u.id
          and up.is_active = true
          and coalesce(up.is_apprenticeship, false) = p_apprenticeship
      ))
      and (p.field_code is null or exists (
        select 1 from public.university_study_fields usf
        join public.study_fields sf on sf.id = usf.study_field_id
        where usf.university_id = u.id and sf.code = p.field_code
      ))
      and (p.raw_q is null or (
        u.name ilike '%' || p.raw_q || '%'
        or coalesce(d.name_en, '') ilike '%' || p.raw_q || '%'
        or (p.norm_q is not null and u.search_text ilike '%' || p.norm_q || '%')
        or exists (
          select 1 from public.university_programs up
          where up.university_id = u.id and up.is_active = true and up.name ilike '%' || p.raw_q || '%'
        )
      ))
  ),
  paged as (
    select *
    from filtered
    order by visa_rank asc, name asc
    offset (greatest(1, coalesce(p_page, 1)) - 1) * greatest(1, least(coalesce(p_page_size, 24), 48))
    limit greatest(1, least(coalesce(p_page_size, 24), 48))
  )
  select jsonb_build_object(
    'total_count', (select count(*)::int from filtered),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', pg.id,
          'name', pg.name,
          'name_en', pg.name_en,
          'country_id', pg.country_id,
          'country_code', pg.country_code,
          'country_name_fr', pg.country_name_fr,
          'country_name_en', pg.country_name_en,
          'country_name_ar', pg.country_name_ar,
          'city', pg.city,
          'region', pg.region,
          'website_url', pg.website_url,
          'teaching_languages', pg.teaching_languages,
          'is_active', pg.is_active,
          'ownership', nullif(pg.ownership, ''),
          'student_visa', pg.student_visa,
          'accepts_non_eu', pg.accepts_non_eu,
          'state_recognised', pg.state_recognised,
          'has_apprenticeship', pg.has_apprenticeship,
          'programmes_count', pg.programmes_count,
          'is_favourite', exists (
            select 1 from public.university_favourites f
            where f.university_id = pg.id and f.user_id = (select auth.uid())
          ),
          'fields', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', sf.id,
                'code', sf.code,
                'name_fr', sf.name_fr,
                'name_en', sf.name_en,
                'name_ar', sf.name_ar
              )
              order by sf.name_en asc
            )
            from public.university_study_fields usf
            join public.study_fields sf on sf.id = usf.study_field_id
            where usf.university_id = pg.id
          ), '[]'::jsonb)
        )
        order by pg.visa_rank asc, pg.name asc
      )
      from paged pg
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.search_training_centres(text, text, text, text, text, text, text, boolean, text, boolean, integer, integer) from public, anon;
grant execute on function public.search_training_centres(text, text, text, text, text, text, text, boolean, text, boolean, integer, integer) to authenticated, service_role;
