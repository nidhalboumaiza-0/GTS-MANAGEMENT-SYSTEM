-- Fix search_students to preserve Module 12 optimized definition + normalize_search_text + s.photo_path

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
  p_page_size integer default 25,
  p_scholarship_id uuid default null,
  p_missing_docs boolean default false,
  p_passport_expiring boolean default false,
  p_owed_days integer default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_staff boolean := public.is_active_staff();
  v_norm_q text := public.normalize_search_text(p_q);
  v_digits_q text := public.extract_phone_digits(p_q);
  v_is_phone_query boolean := length(public.extract_phone_digits(p_q)) >= 3
    and coalesce(p_q, '') !~ '[[:alpha:]]';
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_warn_cutoff date := (v_today + make_interval(months => public.get_passport_warning_months()))::date;
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := greatest(1, least(100, coalesce(p_page_size, 25)));
  v_offset integer := (v_page - 1) * v_page_size;
  v_tokens text[] := case
    when v_norm_q = '' then array[]::text[]
    else array_remove(regexp_split_to_array(v_norm_q, '\s+'), '')
  end;
  v_total_count integer := 0;
  v_month_counts jsonb := '[]'::jsonb;
  v_items jsonb := '[]'::jsonb;
begin
  if not v_is_staff then
    return jsonb_build_object('total_count', 0, 'month_counts', '[]'::jsonb, 'items', '[]'::jsonb);
  end if;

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
      s.photo_path,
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
        not coalesce(p_passport_expiring, false)
        or (s.passport_expiry is not null and s.passport_expiry <= v_warn_cutoff)
      )
      and (
        (p_university_id is null and p_app_status is null)
        or exists (
          select 1 from public.applications a
          where a.student_id = s.id
            and (p_university_id is null or a.university_id = p_university_id)
            and (p_app_status is null or a.status = p_app_status)
        )
      )
      and (
        (not coalesce(p_owed_only, false) and p_owed_days is null)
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
            and (
              p_owed_days is null
              or exists (
                select 1 from public.application_fees af2
                where af2.student_id = s.id
                  and af2.currency = fees.currency
                  and af2.paid_on <= (v_today - make_interval(days => p_owed_days))::date
              )
            )
        )
      )
      and (
        case
          when p_has_visa is true or p_visa_status is not null then exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'visa'
              and (p_visa_status is null or sf.status = p_visa_status)
          )
          when p_has_visa is false and p_visa_status is null then not exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'visa'
          )
          else true
        end
      )
      and (
        case
          when p_has_scholarship is true or p_scholarship_id is not null then exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'scholarship'
              and (p_scholarship_id is null or sf.scholarship_id = p_scholarship_id)
          )
          when p_has_scholarship is false then not exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'scholarship'
          )
          else true
        end
      )
      and (
        not coalesce(p_missing_docs, false)
        or exists (
          select 1
          from public.student_files sf
          join public.student_documents sd on sd.student_file_id = sf.id
          where sf.student_id = s.id
            and sf.status = 'open'
            and sd.is_required = true
            and sd.status in ('missing', 'rejected')
        )
      )
      and (
        v_norm_q = ''
        or (
          not exists (
            select 1 from unnest(v_tokens) as tok
            where s.search_text not like '%' || tok || '%'
          )
          or (v_is_phone_query and public.extract_phone_digits(s.phone) like '%' || v_digits_q || '%')
        )
      )
  ),
  month_agg as (
    select to_char(f.registered_on, 'YYYY-MM') as month_key, count(*)::integer as month_count
    from filtered f
    group by 1
  ),
  paged as (
    select f.*
    from filtered f
    order by f.registered_on desc, f.created_at desc, f.id desc
    limit v_page_size offset v_offset
  ),
  paged_with_docs as (
    select
      p.*,
      coalesce(dp.required_count, 0)::integer as doc_required_count,
      coalesce(dp.validated_count, 0)::integer as doc_validated_count
    from paged p
    left join lateral (
      select
        count(*) filter (where sd.is_required) as required_count,
        count(*) filter (where sd.is_required and sd.status = 'validated') as validated_count
      from public.student_files sf
      join public.student_documents sd on sd.student_file_id = sf.id
      where sf.student_id = p.id
        and sf.kind = 'application'
    ) dp on true
  )
  select
    coalesce((select sum(ma.month_count)::integer from month_agg ma), 0),
    coalesce(
      (select jsonb_agg(jsonb_build_object('month', ma.month_key, 'count', ma.month_count) order by ma.month_key desc) from month_agg ma),
      '[]'::jsonb
    ),
    coalesce(
      (select jsonb_agg(to_jsonb(pwd) order by pwd.registered_on desc, pwd.created_at desc, pwd.id desc) from paged_with_docs pwd),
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
