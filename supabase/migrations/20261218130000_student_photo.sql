-- Module 10B (Part 1): Student profile photo column, Storage policies, audit allow-list, search/dashboard projections

alter table public.students
  add column if not exists photo_path text;

create or replace function public.is_valid_student_photo_path(object_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select object_name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/photo/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$';
$$;

alter table public.students
  drop constraint if exists students_photo_path_valid;

alter table public.students
  add constraint students_photo_path_valid
  check (photo_path is null or public.is_valid_student_photo_path(photo_path));

update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
where id = 'student-files';

create or replace function public.can_read_student_bucket_object(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_active_staff() then
    return false;
  end if;
  return public.is_valid_student_file_path(object_name)
      or public.is_valid_fee_receipt_path(object_name)
      or public.is_valid_student_photo_path(object_name);
end;
$$;

create or replace function public.can_write_student_bucket_object(
  object_name text,
  check_parent boolean default true
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts text[];
  v_student_id uuid;
  v_second_id uuid;
begin
  if public.is_valid_student_file_path(object_name) then
    v_parts := string_to_array(object_name, '/');
    v_student_id := v_parts[1]::uuid;
    if not public.can_edit_student(v_student_id) then
      return false;
    end if;
    if not check_parent then
      return true;
    end if;
    v_second_id := v_parts[2]::uuid;
    return exists (
      select 1 from public.student_documents sd
      where sd.id = v_second_id and sd.student_id = v_student_id
    );
  end if;

  if public.is_valid_fee_receipt_path(object_name) then
    v_parts := string_to_array(object_name, '/');
    v_student_id := v_parts[1]::uuid;
    if not public.can_edit_student(v_student_id) then
      return false;
    end if;
    if not check_parent then
      return true;
    end if;
    v_second_id := v_parts[3]::uuid;
    return exists (
      select 1 from public.application_fees af
      where af.id = v_second_id and af.student_id = v_student_id
    );
  end if;

  if public.is_valid_student_photo_path(object_name) then
    v_parts := string_to_array(object_name, '/');
    v_student_id := v_parts[1]::uuid;
    return public.can_edit_student(v_student_id);
  end if;

  return false;
end;
$$;

create or replace function public.log_activity(
  p_action text,
  p_entity text,
  p_entity_id uuid default null,
  p_details jsonb default '{}'::jsonb,
  p_student_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  if p_action not in (
    'file_download',
    'file_view',
    'fee_receipt_view',
    'fee_receipt_download',
    'export',
    'sign_in',
    'sign_out',
    'password_changed',
    'password_reset',
    'university_import',
    'university_merge',
    'document_file_reused',
    'document_year_added',
    'visa_scholarship_reported',
    'student_photo_added',
    'student_photo_updated',
    'student_photo_deleted'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_action in ('university_import', 'university_merge') and not public.is_admin() then
    raise exception 'Only admins can log %', p_action;
  end if;

  if p_entity is null or btrim(p_entity) = '' then
    raise exception 'Entity is required';
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    p_action,
    btrim(p_entity),
    p_entity_id,
    p_student_id,
    '{}'::jsonb,
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_activity(text, text, uuid, jsonb, uuid) from public;
grant execute on function public.log_activity(text, text, uuid, jsonb, uuid) to authenticated;

-- Include s.photo_path in search_students while keeping the optimized 1-query execution plan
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
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_warn_months integer := public.get_passport_warning_months();
  v_norm_q text := public.normalize_student_search_text(p_q);
  v_digits_q text := public.extract_phone_digits(p_q);
  v_is_phone_query boolean := (length(public.extract_phone_digits(p_q)) >= 3 and coalesce(p_q, '') !~ '[A-Za-z]');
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
      s.photo_path,
      s.created_at
    from public.students s
    where
      (coalesce(p_tab, 'all') <> 'mine' or s.assigned_to = v_uid)
      and (p_country_id is null or s.country_id = p_country_id)
      and (p_year is null or extract(year from s.registered_on)::integer = p_year)
      and (p_month is null or extract(month from s.registered_on)::integer = p_month)
      and (p_level_id is null or s.level_id = p_level_id)
      and (p_status is null or s.status = p_status)
      and (p_assigned_to is null or s.assigned_to = p_assigned_to)
      and (
        p_field_id is null
        or s.desired_study_field_id = p_field_id
        or exists (
          select 1
          from public.applications a
          join public.university_programs up on up.id = a.program_id
          where a.student_id = s.id and up.study_field_id = p_field_id
        )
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
        not (coalesce(p_owed_only, false) or p_owed_days is not null)
        or exists (
          select 1
          from (
            select af.currency, sum(af.amount) as paid
            from public.application_fees af
            where af.student_id = s.id
            group by af.currency
          ) fees
          left join (
            select sp.currency, sum(sp.amount) as recv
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
        (p_has_visa is null and p_visa_status is null)
        or (
          (p_has_visa is true or p_visa_status is not null)
          and exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'visa'
              and (p_visa_status is null or sf.status = p_visa_status)
          )
        )
        or (
          p_has_visa is false and p_visa_status is null
          and not exists (select 1 from public.student_files sf where sf.student_id = s.id and sf.kind = 'visa')
        )
      )
      and (
        (p_has_scholarship is null and p_scholarship_id is null)
        or (
          (p_has_scholarship is true or p_scholarship_id is not null)
          and exists (
            select 1 from public.student_files sf
            where sf.student_id = s.id and sf.kind = 'scholarship'
              and (p_scholarship_id is null or sf.scholarship_id = p_scholarship_id)
          )
        )
        or (
          p_has_scholarship is false and p_scholarship_id is null
          and not exists (select 1 from public.student_files sf where sf.student_id = s.id and sf.kind = 'scholarship')
        )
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
        not coalesce(p_passport_expiring, false)
        or (s.passport_expiry is not null and s.passport_expiry <= (v_today + make_interval(months => v_warn_months))::date)
      )
      and (
        v_norm_q = ''
        or (
          not exists (
            select 1 from unnest(regexp_split_to_array(v_norm_q, '\s+')) as tok
            where tok <> '' and s.search_text not like '%' || tok || '%'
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
    select
      f.*,
      coalesce(docs.req_count, 0)::integer as doc_required_count,
      coalesce(docs.val_count, 0)::integer as doc_validated_count
    from filtered f
    left join lateral (
      select
        count(*) filter (where sd.is_required = true) as req_count,
        count(*) filter (where sd.is_required = true and sd.status = 'validated') as val_count
      from public.student_files sf
      join public.student_documents sd on sd.student_file_id = sf.id
      where sf.student_id = f.id and sf.kind = 'application'
    ) docs on true
    order by f.registered_on desc, f.created_at desc, f.id desc
    limit v_page_size offset v_offset
  )
  select
    coalesce((select sum(ma.month_count)::integer from month_agg ma), 0),
    coalesce(
      (select jsonb_agg(jsonb_build_object('month', ma.month_key, 'count', ma.month_count) order by ma.month_key desc) from month_agg ma),
      '[]'::jsonb
    ),
    coalesce(
      (select jsonb_agg(to_jsonb(p) order by p.registered_on desc, p.created_at desc, p.id desc) from paged p),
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

-- Include s.photo_path in _dashboard_core_payload student attention lists
create or replace function public._dashboard_core_payload(p_only_uid uuid default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_warn_months integer := public.get_passport_warning_months();
  v_totals jsonb;
  v_missing_docs_count integer := 0;
  v_missing_docs jsonb := '[]'::jsonb;
  v_expiring_count integer := 0;
  v_expiring jsonb := '[]'::jsonb;
  v_unready_visas_count integer := 0;
  v_unready_visas jsonb := '[]'::jsonb;
  v_overdue_count integer := 0;
  v_overdue jsonb := '[]'::jsonb;
begin
  select jsonb_build_object(
    'total', count(*)::integer,
    'open', count(*) filter (where s.status = 'open')::integer,
    'completed', count(*) filter (where s.status = 'completed')::integer,
    'archived', count(*) filter (where s.status = 'archived')::integer
  )
  into v_totals
  from public.students s
  where p_only_uid is null or s.assigned_to = p_only_uid;

  with missing_rows as (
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
    coalesce((select jsonb_agg(to_jsonb(mr) order by mr.since_at asc) from (select * from missing_rows order by since_at asc limit 15) mr), '[]'::jsonb)
  into v_missing_docs_count, v_missing_docs
  from missing_rows;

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

  return jsonb_build_object(
    'totals', v_totals,
    'warning_months', v_warn_months,
    'needs_attention', jsonb_build_object(
      'missing_docs_count', v_missing_docs_count,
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
