-- Module 7: Student management
-- 1. Leave desired_study_field_id ready on students for Module 8B (not shown in UI yet)
-- 2. Add index for last-used country per creator
-- 3. Add find_student_duplicates() RPC (email, phone, passport, normalized Latin & Arabic names)
-- 4. Add admin-only set_student_archive_state() RPC (recomputes status cleanly on unarchive)

alter table public.students
  add column if not exists desired_study_field_id uuid;

create index if not exists idx_students_created_by_recent
  on public.students (created_by, created_at desc);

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

create or replace function public.find_student_duplicates(
  p_exclude_student_id uuid default null,
  p_email text default null,
  p_application_email text default null,
  p_phone text default null,
  p_passport_number text default null,
  p_first_name text default null,
  p_last_name text default null,
  p_name_ar text default null
)
returns table (
  id uuid,
  first_name text,
  last_name text,
  name_ar text,
  country_id uuid,
  level_id uuid,
  status public.student_file_status,
  match_reasons text[]
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      nullif(lower(btrim(coalesce(p_email, ''))), '') as norm_email,
      nullif(lower(btrim(coalesce(p_application_email, ''))), '') as norm_app_email,
      nullif(public.normalize_phone_digits(p_phone), '') as norm_phone,
      nullif(upper(regexp_replace(btrim(coalesce(p_passport_number, '')), '\s+', '', 'g')), '') as norm_passport,
      nullif(public.normalize_search_text(concat_ws(' ', p_first_name, p_last_name)), '') as norm_latin,
      nullif(public.normalize_search_text(p_name_ar), '') as norm_ar
  ),
  matched as (
    select
      s.id,
      s.first_name,
      s.last_name,
      s.name_ar,
      s.country_id,
      s.level_id,
      s.status,
      array_remove(array[
        case
          when pr.norm_passport is not null
           and upper(regexp_replace(btrim(coalesce(s.passport_number, '')), '\s+', '', 'g')) = pr.norm_passport
          then 'passport'
        end,
        case
          when (
            pr.norm_email is not null and lower(btrim(coalesce(s.email, ''))) = pr.norm_email
          ) or (
            pr.norm_email is not null and lower(btrim(coalesce(s.application_email, ''))) = pr.norm_email
          ) or (
            pr.norm_app_email is not null and lower(btrim(coalesce(s.email, ''))) = pr.norm_app_email
          ) or (
            pr.norm_app_email is not null and lower(btrim(coalesce(s.application_email, ''))) = pr.norm_app_email
          )
          then 'email'
        end,
        case
          when pr.norm_phone is not null
           and char_length(pr.norm_phone) >= 6
           and public.normalize_phone_digits(s.phone) = pr.norm_phone
          then 'phone'
        end,
        case
          when pr.norm_latin is not null
           and char_length(pr.norm_latin) >= 3
           and (
             public.normalize_search_text(concat_ws(' ', s.first_name, s.last_name)) = pr.norm_latin
             or extensions.similarity(
               public.normalize_search_text(concat_ws(' ', s.first_name, s.last_name)),
               pr.norm_latin
             ) >= 0.5
           )
          then 'name_latin'
        end,
        case
          when pr.norm_ar is not null
           and char_length(pr.norm_ar) >= 3
           and nullif(public.normalize_search_text(s.name_ar), '') is not null
           and (
             public.normalize_search_text(s.name_ar) = pr.norm_ar
             or extensions.similarity(public.normalize_search_text(s.name_ar), pr.norm_ar) >= 0.5
           )
          then 'name_ar'
        end
      ], null) as reasons
    from public.students s
    cross join params pr
    where public.is_active_staff()
      and (p_exclude_student_id is null or s.id <> p_exclude_student_id)
  )
  select
    m.id,
    m.first_name,
    m.last_name,
    m.name_ar,
    m.country_id,
    m.level_id,
    m.status,
    m.reasons as match_reasons
  from matched m
  where coalesce(array_length(m.reasons, 1), 0) > 0
  order by array_length(m.reasons, 1) desc, m.first_name asc
  limit 5;
$$;

revoke all on function public.find_student_duplicates(uuid, text, text, text, text, text, text, text) from public;
grant execute on function public.find_student_duplicates(uuid, text, text, text, text, text, text, text) to authenticated;

create or replace function public.set_student_archive_state(
  p_student_id uuid,
  p_archived boolean
)
returns public.student_file_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.student_file_status;
  v_next public.student_file_status;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select status into v_current
  from public.students
  where id = p_student_id;

  if not found then
    raise exception 'Student not found';
  end if;

  if p_archived then
    if v_current <> 'archived' then
      perform set_config('app.internal_student_status_update', 'on', true);
      update public.students
      set status = 'archived', updated_at = now()
      where id = p_student_id;
      perform set_config('app.internal_student_status_update', 'off', true);
    end if;
    return 'archived'::public.student_file_status;
  end if;

  if v_current = 'archived' then
    perform set_config('app.internal_student_status_update', 'on', true);
    update public.students
    set status = 'open', updated_at = now()
    where id = p_student_id;
    perform set_config('app.internal_student_status_update', 'off', true);
    perform public.recompute_student_status(p_student_id);
  end if;

  select status into v_next
  from public.students
  where id = p_student_id;

  return v_next;
end;
$$;

revoke all on function public.set_student_archive_state(uuid, boolean) from public;
grant execute on function public.set_student_archive_state(uuid, boolean) to authenticated;
