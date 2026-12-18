-- Restore Module 7 behavior for normalize_phone_digits (Tunisian +216/00216 stripping for duplicate detection)
-- and use extract_phone_digits (all digits) for Module 9 partial phone search & trigram index.

drop index if exists public.idx_students_phone_digits_trgm;

create or replace function public.normalize_phone_digits(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when input is null then ''
    else (
      select case
        when digits like '00216%' and char_length(digits) >= 13 then substr(digits, 6)
        when digits like '216%' and char_length(digits) >= 11 then substr(digits, 4)
        else digits
      end
      from (select regexp_replace(input, '\D', '', 'g') as digits) d
    )
  end;
$$;

create or replace function public.extract_phone_digits(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select regexp_replace(coalesce(input, ''), '[^0-9]+', '', 'g');
$$;

create index idx_students_phone_digits_trgm
  on public.students using gin ((public.extract_phone_digits(phone)) extensions.gin_trgm_ops);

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
  p_page_size integer default 25
)
returns jsonb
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
    where (p_tab <> 'mine' or s.assigned_to = v_uid)
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_year is null or extract(year from s.registered_on)::integer = p_year)
      and (p_month is null or extract(month from s.registered_on)::integer = p_month)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_status is null or s.status = p_status)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
      and (p_field_id is null or s.desired_study_field_id = p_field_id)
      and (
        (p_university_id is null and p_app_status is null)
        or exists (
          select 1
          from public.applications a
          where a.student_id = s.id
            and (p_university_id is null or a.university_id = p_university_id)
            and (p_app_status is null or a.status = p_app_status)
        )
      )
      and (
        not coalesce(p_owed_only, false)
        or exists (
          select 1
          from (
            select af.currency, coalesce(sum(af.amount), 0) as paid
            from public.application_fees af
            where af.student_id = s.id
            group by af.currency
          ) fees
          left join (
            select sp.currency, coalesce(sum(sp.amount), 0) as recv
            from public.student_payments sp
            where sp.student_id = s.id
            group by sp.currency
          ) pays on pays.currency = fees.currency
          where fees.paid > coalesce(pays.recv, 0)
        )
      )
      and (
        (p_has_visa is null and p_visa_status is null)
        or (
          (p_has_visa is true or p_visa_status is not null)
          and exists (
            select 1
            from public.student_files sf
            where sf.student_id = s.id
              and sf.kind = 'visa'
              and (p_visa_status is null or sf.status = p_visa_status)
          )
        )
        or (
          p_has_visa is false
          and p_visa_status is null
          and not exists (
            select 1
            from public.student_files sf
            where sf.student_id = s.id
              and sf.kind = 'visa'
          )
        )
      )
      and (
        p_has_scholarship is null
        or (
          p_has_scholarship is true
          and exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'scholarship'
          )
        )
        or (
          p_has_scholarship is false
          and not exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'scholarship'
          )
        )
      )
      and (
        v_norm_q = ''
        or not exists (
          select 1
          from unnest(regexp_split_to_array(v_norm_q, '\s+')) as tok
          where tok <> ''
            and s.search_text not like '%' || tok || '%'
        )
        or (
          v_is_phone_query
          and public.extract_phone_digits(s.phone) like '%' || v_digits_q || '%'
        )
      )
  ),
  month_agg as (
    select
      to_char(f.registered_on, 'YYYY-MM') as month_key,
      count(*)::integer as month_count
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
      (
        select jsonb_agg(
          jsonb_build_object('month', ma.month_key, 'count', ma.month_count)
          order by ma.month_key desc
        )
        from month_agg ma
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          to_jsonb(p)
          order by p.registered_on desc, p.created_at desc, p.id desc
        )
        from paged p
      ),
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
