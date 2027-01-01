-- Module 20A: Training centres (centres de formation) schema, level, study fields, and isolation.
-- Architecture: training centres are rows in public.universities with kind = 'training_center'.
-- No parallel training_centers or applications table is created.

-- 1. Extend universities.kind check constraint with 'training_center'
alter table public.universities drop constraint if exists universities_kind_check;

do $$
declare
  v_con text;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.universities'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ~* '\ykind\y'
  loop
    execute format('alter table public.universities drop constraint %I', v_con);
  end loop;
end;
$$;

alter table public.universities
  add constraint universities_kind_check
  check (kind in ('university', 'school', 'platform', 'training_center'));

-- 2. One-to-one training_center_details table
create table if not exists public.training_center_details (
  university_id uuid primary key references public.universities(id) on delete cascade,
  name_en text,
  ownership text check (ownership is null or ownership in ('public', 'private', 'public_private')),
  accepts_non_eu text not null default 'unclear' check (accepts_non_eu in ('yes', 'no', 'unclear')),
  student_visa text not null default 'unclear' check (student_visa in ('yes', 'no', 'unclear')),
  visa_type text,
  visa_notes text,
  state_recognised boolean,
  recognition text,
  accommodation_help boolean,
  minimum_diploma text,
  entrance_selection text,
  language_level text,
  age_requirement text,
  source_urls text[] not null default '{}',
  last_checked_on date,
  related_university_id uuid references public.universities(id) on delete set null,
  edited_by_human boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_training_center_details_related_univ
  on public.training_center_details (related_university_id);

drop trigger if exists set_training_center_details_updated_at on public.training_center_details;
create trigger set_training_center_details_updated_at
  before update on public.training_center_details
  for each row execute function public.set_updated_at();

create or replace function public.enforce_training_center_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  select u.kind into v_kind
  from public.universities u
  where u.id = new.university_id;

  if v_kind is distinct from 'training_center' then
    raise exception 'training_center_details requires parent universities.kind = training_center';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_training_center_kind() from public, anon;
grant execute on function public.enforce_training_center_kind() to authenticated, service_role;

drop trigger if exists trg_enforce_training_center_kind on public.training_center_details;
create trigger trg_enforce_training_center_kind
  before insert or update of university_id on public.training_center_details
  for each row execute function public.enforce_training_center_kind();

alter table public.training_center_details enable row level security;
revoke all on table public.training_center_details from public, anon;
grant select, insert, update, delete on table public.training_center_details to authenticated, service_role;

-- Read mirrors universities_select_scoped (zero access for anon or student accounts)
drop policy if exists training_center_details_select_scoped on public.training_center_details;
create policy training_center_details_select_scoped
  on public.training_center_details for select
  to authenticated
  using (
    exists (
      select 1
      from public.universities u
      where u.id = training_center_details.university_id
        and (
          (u.agency_id is null and (select public.is_active_staff()))
          or u.agency_id = (select public.current_agency_id())
          or (select public.is_super_admin())
        )
    )
  );

-- Write mirrors universities_update_own_agency_admin (multi-tenant parent check)
drop policy if exists training_center_details_insert_own_agency_admin on public.training_center_details;
create policy training_center_details_insert_own_agency_admin
  on public.training_center_details for insert
  to authenticated
  with check (
    (select public.is_admin())
    and exists (
      select 1
      from public.universities u
      where u.id = training_center_details.university_id
        and (u.agency_id is null or u.agency_id = (select public.current_agency_id()))
    )
  );

drop policy if exists training_center_details_update_own_agency_admin on public.training_center_details;
create policy training_center_details_update_own_agency_admin
  on public.training_center_details for update
  to authenticated
  using (
    (select public.is_admin())
    and exists (
      select 1
      from public.universities u
      where u.id = training_center_details.university_id
        and (u.agency_id is null or u.agency_id = (select public.current_agency_id()))
    )
  )
  with check (
    (select public.is_admin())
    and exists (
      select 1
      from public.universities u
      where u.id = training_center_details.university_id
        and (u.agency_id is null or u.agency_id = (select public.current_agency_id()))
    )
  );

drop policy if exists training_center_details_delete_own_agency_admin on public.training_center_details;
create policy training_center_details_delete_own_agency_admin
  on public.training_center_details for delete
  to authenticated
  using (
    (select public.is_admin())
    and exists (
      select 1
      from public.universities u
      where u.id = training_center_details.university_id
        and u.agency_id = (select public.current_agency_id())
    )
  );

-- 3. New nullable vocational columns on university_programs
alter table public.university_programs
  add column if not exists diploma_name text,
  add column if not exists tuition_text text,
  add column if not exists duration_months numeric(4,1),
  add column if not exists eqf_level smallint,
  add column if not exists is_apprenticeship boolean,
  add column if not exists intake_months smallint[],
  add column if not exists application_deadline_text text,
  add column if not exists source_key text;

alter table public.university_programs
  drop constraint if exists university_programs_duration_months_check,
  drop constraint if exists university_programs_eqf_level_check,
  drop constraint if exists university_programs_intake_months_check;

alter table public.university_programs
  add constraint university_programs_duration_months_check
    check (duration_months is null or duration_months > 0),
  add constraint university_programs_eqf_level_check
    check (eqf_level is null or eqf_level between 1 and 8),
  add constraint university_programs_intake_months_check
    check (intake_months is null or intake_months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]);

create unique index if not exists idx_university_programs_univ_source_key
  on public.university_programs (university_id, source_key)
  where source_key is not null;

-- 4. New level formation_pro (no required documents seeded so lists show "À confirmer")
insert into public.levels (code, name_fr, name_en, name_ar, is_active, sort_order)
values ('formation_pro', 'Formation professionnelle', 'Vocational training', 'تكوين مهني', true, 5)
on conflict (code) do nothing;

-- 5. New vocational study fields (FR / EN / AR)
insert into public.study_fields (code, name_fr, name_en, name_ar, is_active, sort_order)
values
  ('culinary_arts', 'Arts culinaires et pâtisserie', 'Culinary Arts & Pastry', 'فنون الطهي والحلويات', true, 38),
  ('beauty_hairdressing', 'Esthétique et coiffure', 'Beauty & Hairdressing', 'التجميل والحلاقة', true, 39),
  ('logistics_transport', 'Logistique et transport', 'Logistics & Transport', 'اللوجستيات والنقل', true, 40),
  ('construction_trades', 'Métiers du bâtiment et construction', 'Construction & Building Trades', 'مهن البناء والتشييد', true, 41),
  ('automotive_mechanics', 'Mécanique et automobile', 'Automotive & Mechanics', 'الميكانيك والسيارات', true, 42),
  ('aviation_airport', 'Aviation et services aéroportuaires', 'Aviation & Airport Services', 'الطيران وخدمات المطارات', true, 43)
on conflict (code) do nothing;

-- 6. Keep assistant catalog search strictly university-only until Module 20D
create or replace function public.search_catalog_for_assistant(
  p_country_code text default null,
  p_field_code text default null,
  p_level_code text default null,
  p_offers_doctorate boolean default null,
  p_teaching_language text default null,
  p_program_query text default null,
  p_query text default null,
  p_limit integer default 12
)
returns table (
  id uuid,
  name text,
  city text,
  country_code text,
  country_name_fr text,
  application_url text,
  how_to_apply text,
  required_documents jsonb,
  language_requirement text,
  teaching_languages text[],
  offers_doctorate boolean,
  default_fee_amount integer,
  fee_currency text,
  is_free boolean,
  matching_programs jsonb,
  agency_total bigint,
  agency_accepted bigint,
  agency_refused bigint,
  agency_pending bigint,
  agency_withdrawn bigint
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
    u.application_url,
    u.how_to_apply,
    u.required_documents,
    u.language_requirement,
    u.teaching_languages,
    u.offers_doctorate,
    u.default_fee_amount,
    u.fee_currency,
    u.is_free,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'teachingLanguage', p.teaching_language, 'isFree', p.is_free, 'feeAmount', p.fee_amount, 'feeCurrency', p.fee_currency))
        from (
          select up.id, up.name, up.teaching_language, up.is_free, up.fee_amount, up.fee_currency
            from public.university_programs up
           where up.university_id = u.id
             and up.is_active = true
             and (p_program_query is null or up.name ilike '%' || btrim(p_program_query) || '%')
           order by up.name
           limit 5
        ) p
    ), '[]'::jsonb) as matching_programs,
    (select count(*) from public.applications a where a.university_id = u.id) as agency_total,
    (select count(*) from public.applications a where a.university_id = u.id and a.status = 'accepted') as agency_accepted,
    (select count(*) from public.applications a where a.university_id = u.id and a.status = 'refused') as agency_refused,
    (select count(*) from public.applications a where a.university_id = u.id and a.status in ('preparing', 'submitted')) as agency_pending,
    (select count(*) from public.applications a where a.university_id = u.id and a.status = 'withdrawn') as agency_withdrawn
  from public.universities u
  join public.countries c on c.id = u.country_id
  where u.is_active = true
    and u.kind <> 'training_center'
    and (p_country_code is null or c.code = lower(btrim(p_country_code)))
    and (p_offers_doctorate is null or u.offers_doctorate = p_offers_doctorate)
    and (p_teaching_language is null or exists (
      select 1 from unnest(coalesce(u.teaching_languages, '{}')) tl
       where lower(tl) like '%' || lower(btrim(p_teaching_language)) || '%'
    ))
    and (p_query is null or u.name ilike '%' || btrim(p_query) || '%' or u.search_text like '%' || public.normalize_search_text(p_query) || '%')
    and (p_field_code is null or exists (
      select 1 from public.university_study_fields usf
      join public.study_fields sf on sf.id = usf.study_field_id
       where usf.university_id = u.id and sf.code = lower(btrim(p_field_code))
    ))
    and (p_level_code is null or exists (
      select 1 from public.university_levels ul
      join public.levels lv on lv.id = ul.level_id
       where ul.university_id = u.id and lv.code = lower(btrim(p_level_code))
    ))
    and (p_program_query is null or exists (
      select 1 from public.university_programs up
       where up.university_id = u.id and up.is_active = true and up.name ilike '%' || btrim(p_program_query) || '%'
    ))
  order by u.name
  limit greatest(1, least(coalesce(p_limit, 12), 20));
$$;

revoke all on function public.search_catalog_for_assistant(text, text, text, boolean, text, text, text, integer) from public, anon;
grant execute on function public.search_catalog_for_assistant(text, text, text, boolean, text, text, text, integer) to authenticated;
