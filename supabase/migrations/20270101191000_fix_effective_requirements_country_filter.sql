-- Fix missing r.country_id = p_country_id filter in effective_requirements() country_level CTE.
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
      and r.country_id = p_country_id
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
