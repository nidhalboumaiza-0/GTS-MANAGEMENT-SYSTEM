-- Module 9: Generated normalized search column (Latin unaccent + Arabic normalization + phone digits),
-- pg_trgm GIN indexes, and database-side search_students RPC for combined filters and monthly groups.

-- 1. Fix Arabic diacritics/tatweel escape handling and add phone-digits + composite search helpers
create or replace function public.normalize_search_text(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      translate(
        regexp_replace(
          lower(extensions.unaccent('extensions.unaccent', coalesce(input, ''))),
          E'[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]+',
          '',
          'g'
        ),
        'أإآٱىة',
        'اااايه'
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

create or replace function public.normalize_phone_digits(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select regexp_replace(coalesce(input, ''), '[^0-9]+', '', 'g');
$$;

create or replace function public.build_student_search_text(
  p_first_name text,
  p_last_name text,
  p_name_ar text,
  p_phone text,
  p_email text,
  p_application_email text,
  p_passport_number text
)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select public.normalize_search_text(
    concat_ws(
      ' ',
      p_first_name,
      p_last_name,
      p_name_ar,
      p_phone,
      public.normalize_phone_digits(p_phone),
      p_email,
      p_application_email,
      p_passport_number
    )
  );
$$;

-- 2. Replace before_student_write() to keep guard checks while delegating search_text to a generated column
create or replace function public.before_student_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if auth.uid() is not null and not public.is_admin() then
      if new.registered_on is distinct from old.registered_on then
        raise exception 'Only admins can change registered_on after creation';
      end if;
      if new.assigned_to is distinct from old.assigned_to then
        raise exception 'Only admins can reassign students';
      end if;
      if new.created_by is distinct from old.created_by then
        raise exception 'Cannot change created_by';
      end if;
      if new.status is distinct from old.status
         and coalesce(current_setting('app.internal_student_status_update', true), '') <> 'on' then
        raise exception 'Only admins or checklist triggers can change student status';
      end if;
    end if;
  end if;

  return new;
end;
$$;

-- Recreate search_text as a generated stored column + pg_trgm indexes
drop index if exists public.idx_students_search_trgm;
alter table public.students drop column if exists search_text;
alter table public.students
  add column search_text text generated always as (
    public.build_student_search_text(
      first_name,
      last_name,
      name_ar,
      phone,
      email,
      application_email,
      passport_number
    )
  ) stored;

create index idx_students_search_trgm
  on public.students using gin (search_text extensions.gin_trgm_ops);

create index if not exists idx_students_phone_digits_trgm
  on public.students using gin ((public.normalize_phone_digits(phone)) extensions.gin_trgm_ops);

create index if not exists idx_students_registered_order
  on public.students (registered_on desc, created_at desc, id desc);

create index if not exists idx_students_country_level
  on public.students (country_id, level_id);

create index if not exists idx_applications_student_univ_status
  on public.applications (student_id, university_id, status);

create index if not exists idx_student_files_student_kind_status
  on public.student_files (student_id, kind, status);

-- 3. Database-side search, combined filters, monthly counts, and pagination RPC
-- Security invoker ensures RLS (active staff / disabled employee) always applies.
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
  v_digits_q text := public.normalize_phone_digits(p_q);
  v_is_phone_query boolean := length(public.normalize_phone_digits(p_q)) >= 3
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
          and public.normalize_phone_digits(s.phone) like '%' || v_digits_q || '%'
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

revoke all on function public.search_students(
  text, uuid, integer, integer, uuid, public.student_file_status, uuid,
  uuid, uuid, text, boolean, boolean, public.student_file_status, boolean,
  text, integer, integer
) from public;

grant execute on function public.search_students(
  text, uuid, integer, integer, uuid, public.student_file_status, uuid,
  uuid, uuid, text, boolean, boolean, public.student_file_status, boolean,
  text, integer, integer
) to authenticated;
