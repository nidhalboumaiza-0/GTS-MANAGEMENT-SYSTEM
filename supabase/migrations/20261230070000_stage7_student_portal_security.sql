-- Stage 7: Student space zero-trust security base.
-- Tables: student_accounts, auth_rate_limits.
-- Columns: applications (status_set_by_ai, status_confirmed_at, status_confirmed_by),
--          student_documents (rejection_visible_to_student).
-- Safe defaults in app_settings (all student portal switches OFF).
-- Bidirectional staff/student mutual-exclusion triggers.
-- Parameterless portal_* RPCs with strict column allowlists.
-- Revoke execute on recompute_student*_status from authenticated.

-- 1. Safe default settings for the student space (all OFF by default)
insert into public.app_settings (key, value)
values
  ('student_portal_enabled', 'false'::jsonb),
  ('student_portal_allow_files', 'false'::jsonb),
  ('student_portal_allow_payments', 'false'::jsonb),
  ('student_portal_contact_text', '""'::jsonb)
on conflict (key) do nothing;

-- 2. Stage 7/8 protection columns on existing tables
alter table public.applications
  add column if not exists status_set_by_ai boolean not null default false,
  add column if not exists status_confirmed_at timestamptz default now(),
  add column if not exists status_confirmed_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_applications_status_confirmed_by on public.applications (status_confirmed_by);

alter table public.student_documents
  add column if not exists rejection_visible_to_student boolean not null default false;

-- 3. student_accounts table (one account per student; never a profiles row)
create table if not exists public.student_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  student_id uuid not null unique references public.students(id) on delete cascade,
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sign_in_at timestamptz
);

create index if not exists idx_student_accounts_created_by on public.student_accounts (created_by);

create trigger set_student_accounts_updated_at
  before update on public.student_accounts
  for each row execute function public.set_updated_at();

alter table public.student_accounts enable row level security;

-- Staff who can read students may read student_accounts metadata (admins all, employees their own)
create policy student_accounts_select_staff
  on public.student_accounts for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_active_staff())
      and exists (
        select 1 from public.students s
        where s.id = student_accounts.student_id
          and s.assigned_to = (select auth.uid())
      )
    )
  );

-- No insert/update/delete policies for authenticated/anon: writes happen only via service_role after server checks
grant select on table public.student_accounts to authenticated;
grant select, insert, update, delete on table public.student_accounts to service_role;
revoke all on table public.student_accounts from anon;

-- 4. Bidirectional mutual-exclusion triggers (enforced even with service_role)
create or replace function public.forbid_student_if_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.profiles where id = new.user_id) then
    raise exception 'User is already a staff account and cannot be a student account';
  end if;
  return new;
end;
$$;

revoke all on function public.forbid_student_if_staff() from public, anon, authenticated;
grant execute on function public.forbid_student_if_staff() to service_role;

drop trigger if exists trg_forbid_student_if_staff on public.student_accounts;
create trigger trg_forbid_student_if_staff
  before insert or update of user_id on public.student_accounts
  for each row execute function public.forbid_student_if_staff();

create or replace function public.forbid_staff_if_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.student_accounts where user_id = new.id) then
    raise exception 'User is already a student account and cannot be a staff account';
  end if;
  return new;
end;
$$;

revoke all on function public.forbid_staff_if_student() from public, anon, authenticated;
grant execute on function public.forbid_staff_if_student() to service_role;

drop trigger if exists trg_forbid_staff_if_student on public.profiles;
create trigger trg_forbid_staff_if_student
  before insert or update of id on public.profiles
  for each row execute function public.forbid_staff_if_student();

-- 5. Database-backed login rate limiter (hashed keys only; service_role only)
create table if not exists public.auth_rate_limits (
  key_hash text primary key,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.auth_rate_limits enable row level security;
revoke all on table public.auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_rate_limits to service_role;

create or replace function public.check_and_record_login_attempt(
  p_key_hash text,
  p_max_attempts integer default 5,
  p_window_seconds integer default 900,
  p_lock_seconds integer default 900
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_row public.auth_rate_limits%rowtype;
  v_attempts integer;
  v_locked_until timestamptz;
begin
  if p_key_hash is null or char_length(p_key_hash) < 16 then
    raise exception 'Invalid rate limit key hash';
  end if;

  insert into public.auth_rate_limits (key_hash, attempts, window_started_at, locked_until, updated_at)
  values (p_key_hash, 0, v_now, null, v_now)
  on conflict (key_hash) do nothing;

  select * into v_row from public.auth_rate_limits where key_hash = p_key_hash for update;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return jsonb_build_object('allowed', false, 'attempts', v_row.attempts, 'locked_until', v_row.locked_until);
  end if;

  if v_row.window_started_at + make_interval(secs => p_window_seconds) <= v_now then
    v_attempts := 1;
    v_locked_until := null;
    update public.auth_rate_limits
    set attempts = v_attempts, window_started_at = v_now, locked_until = null, updated_at = v_now
    where key_hash = p_key_hash;
  else
    v_attempts := v_row.attempts + 1;
    v_locked_until := case when v_attempts >= p_max_attempts then v_now + make_interval(secs => p_lock_seconds) else null end;
    update public.auth_rate_limits
    set attempts = v_attempts, locked_until = v_locked_until, updated_at = v_now
    where key_hash = p_key_hash;
  end if;

  return jsonb_build_object(
    'allowed', v_locked_until is null,
    'attempts', v_attempts,
    'locked_until', v_locked_until
  );
end;
$$;

revoke all on function public.check_and_record_login_attempt(text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.check_and_record_login_attempt(text, integer, integer, integer) to service_role;

create or replace function public.reset_login_attempts(p_key_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.auth_rate_limits where key_hash = p_key_hash;
end;
$$;

revoke all on function public.reset_login_attempts(text) from public, anon, authenticated;
grant execute on function public.reset_login_attempts(text) to service_role;

-- 6. Revoke direct execution of recompute_student*_status from authenticated (triggers / service_role only)
revoke execute on function public.recompute_student_file_status(uuid) from public, anon, authenticated;
revoke execute on function public.recompute_student_status(uuid) from public, anon, authenticated;
grant execute on function public.recompute_student_file_status(uuid) to service_role;
grant execute on function public.recompute_student_status(uuid) to service_role;

-- 7. Internal portal setting/guard helpers (revoked from public, anon, authenticated)
create or replace function public._portal_bool_setting(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when jsonb_typeof(value) = 'boolean' then value::boolean
      when jsonb_typeof(value) = 'string' then lower(btrim(value #>> '{}')) = 'true'
      else false
    end
    from public.app_settings
    where key = p_key
    limit 1
  ), false);
$$;

revoke all on function public._portal_bool_setting(text) from public, anon, authenticated;
grant execute on function public._portal_bool_setting(text) to service_role;

create or replace function public._portal_text_setting(p_key text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when jsonb_typeof(value) = 'string' then btrim(value #>> '{}')
      else ''
    end
    from public.app_settings
    where key = p_key
    limit 1
  ), '');
$$;

revoke all on function public._portal_text_setting(text) from public, anon, authenticated;
grant execute on function public._portal_text_setting(text) to service_role;

create or replace function public.require_active_portal_student(p_allow_must_change boolean default false)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_acc public.student_accounts%rowtype;
  v_status public.student_file_status;
begin
  if v_uid is null then
    raise exception 'Portal unauthorized';
  end if;
  if not public._portal_bool_setting('student_portal_enabled') then
    raise exception 'Portal disabled';
  end if;
  if exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Portal forbidden for staff';
  end if;

  select * into v_acc from public.student_accounts where user_id = v_uid;
  if not found or not v_acc.is_active then
    raise exception 'Portal account inactive';
  end if;
  if v_acc.must_change_password and not p_allow_must_change then
    raise exception 'Password change required';
  end if;

  select status into v_status from public.students where id = v_acc.student_id;
  if not found or v_status = 'archived' then
    raise exception 'Student archived or missing';
  end if;

  return v_acc.student_id;
end;
$$;

revoke all on function public.require_active_portal_student(boolean) from public, anon, authenticated;
grant execute on function public.require_active_portal_student(boolean) to service_role;

-- 8. Parameterless portal payload builder (shared by portal_* RPCs & staff preview)
create or replace function public._build_portal_home_payload(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_s record;
  v_missing jsonb;
  v_has_app boolean;
  v_has_accepted boolean;
  v_has_visa boolean;
begin
  select s.first_name, s.status, c.code as country_code, c.name_fr as country_fr, c.name_en as country_en, c.name_ar as country_ar,
         l.code as level_code, l.name_fr as level_fr, l.name_en as level_en, l.name_ar as level_ar
  into v_s
  from public.students s
  join public.countries c on c.id = s.country_id
  join public.levels l on l.id = s.level_id
  where s.id = p_student_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', dt.code, 'nameFr', dt.name_fr, 'nameEn', dt.name_en, 'nameAr', dt.name_ar,
    'status', sd.status, 'fileKind', sf.kind,
    'rejectionReason', case when sd.status = 'rejected' and sd.rejection_visible_to_student then sd.rejection_reason else null end
  ) order by case when sd.status = 'rejected' then 0 else 1 end, dt.sort_order), '[]'::jsonb)
  into v_missing
  from public.student_documents sd
  join public.student_files sf on sf.id = sd.student_file_id
  join public.document_types dt on dt.id = sd.document_type_id
  where sd.student_id = p_student_id
    and sd.excluded_at is null
    and sd.is_required = true
    and sd.status in ('missing', 'rejected')
    and dt.is_sensitive = false;

  select exists(select 1 from public.applications where student_id = p_student_id) into v_has_app;
  select exists(select 1 from public.applications where student_id = p_student_id and status = 'accepted' and (not status_set_by_ai or status_confirmed_at is not null)) into v_has_accepted;
  select exists(select 1 from public.student_files where student_id = p_student_id and kind = 'visa') into v_has_visa;

  return jsonb_build_object(
    'firstName', v_s.first_name,
    'countryCode', v_s.country_code,
    'countryNameFr', v_s.country_fr,
    'countryNameEn', v_s.country_en,
    'countryNameAr', v_s.country_ar,
    'levelCode', v_s.level_code,
    'levelNameFr', v_s.level_fr,
    'levelNameEn', v_s.level_en,
    'levelNameAr', v_s.level_ar,
    'fileStatus', v_s.status,
    'progress', jsonb_build_object(
      'dossierDone', v_s.status = 'completed',
      'applicationsStarted', v_has_app,
      'responseReceived', v_has_accepted,
      'visaStarted', v_has_visa
    ),
    'missingDocs', v_missing,
    'agencyContactText', public._portal_text_setting('student_portal_contact_text')
  );
end;
$$;

revoke all on function public._build_portal_home_payload(uuid) from public, anon, authenticated;
grant execute on function public._build_portal_home_payload(uuid) to service_role;

create or replace function public._build_portal_documents_payload(p_student_id uuid, p_allow_files boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'allowFiles', p_allow_files,
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', dt.code,
        'nameFr', dt.name_fr,
        'nameEn', dt.name_en,
        'nameAr', dt.name_ar,
        'fileKind', sf.kind,
        'status', sd.status,
        'isRequired', sd.is_required,
        'needsTranslation', sd.needs_translation,
        'yearLabel', sd.year_label,
        'rejectionReason', case when sd.status = 'rejected' and sd.rejection_visible_to_student then sd.rejection_reason else null end,
        'files', case when p_allow_files then coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', df.id,
            'kind', df.kind,
            'originalName', df.original_name,
            'mimeType', df.mime_type,
            'size', df.size,
            'createdAt', df.created_at
          ) order by df.created_at desc)
          from public.document_files df
          where df.student_document_id = sd.id
        ), '[]'::jsonb) else '[]'::jsonb end
      ) order by case sd.status when 'rejected' then 0 when 'missing' then 1 when 'to_translate' then 2 when 'received' then 3 when 'translated' then 4 else 5 end, dt.sort_order)
      from public.student_documents sd
      join public.student_files sf on sf.id = sd.student_file_id
      join public.document_types dt on dt.id = sd.document_type_id
      where sd.student_id = p_student_id
        and sd.excluded_at is null
        and dt.is_sensitive = false
    ), '[]'::jsonb)
  );
$$;

revoke all on function public._build_portal_documents_payload(uuid, boolean) from public, anon, authenticated;
grant execute on function public._build_portal_documents_payload(uuid, boolean) to service_role;

create or replace function public._build_portal_applications_payload(p_student_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'applications', coalesce((
      select jsonb_agg(jsonb_build_object(
        'universityName', u.name,
        'city', u.city,
        'countryCode', c.code,
        'programName', up.name,
        'appliedOn', a.applied_on,
        'status', case
          when a.status_set_by_ai and a.status_confirmed_at is null and a.status in ('accepted', 'refused') then 'submitted'
          else a.status::text
        end,
        'awaitingAgencyConfirmation', (a.status_set_by_ai and a.status_confirmed_at is null and a.status in ('accepted', 'refused'))
      ) order by a.applied_on desc, a.created_at desc)
      from public.applications a
      join public.universities u on u.id = a.university_id
      join public.countries c on c.id = u.country_id
      left join public.university_programs up on up.id = a.program_id
      where a.student_id = p_student_id
    ), '[]'::jsonb)
  );
$$;

revoke all on function public._build_portal_applications_payload(uuid) from public, anon, authenticated;
grant execute on function public._build_portal_applications_payload(uuid) to service_role;

create or replace function public._build_portal_visa_payload(p_student_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'visaFiles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'countryCode', c.code,
        'countryNameFr', c.name_fr,
        'countryNameEn', c.name_en,
        'countryNameAr', c.name_ar,
        'visaName', coalesce(vt.visa_name, vt.visa_type, ''),
        'fees', vt.visa_fee,
        'processingTime', vt.processing_time,
        'steps', vt.how_to_apply,
        'verified', exists(select 1 from public.requirement_list_verifications rlv where rlv.list_kind = 'visa' and rlv.visa_type_id = sf.visa_type_id and rlv.verified_at is not null),
        'documents', coalesce((
          select jsonb_agg(jsonb_build_object(
            'nameFr', dt.name_fr, 'nameEn', dt.name_en, 'nameAr', dt.name_ar,
            'status', sd.status, 'needsTranslation', sd.needs_translation
          ) order by dt.sort_order)
          from public.student_documents sd
          join public.document_types dt on dt.id = sd.document_type_id
          where sd.student_file_id = sf.id
            and sd.excluded_at is null
            and dt.is_sensitive = false
        ), '[]'::jsonb)
      ) order by sf.created_at desc)
      from public.student_files sf
      join public.visa_types vt on vt.id = sf.visa_type_id
      join public.countries c on c.id = vt.country_id
      where sf.student_id = p_student_id and sf.kind = 'visa'
    ), '[]'::jsonb)
  );
$$;

revoke all on function public._build_portal_visa_payload(uuid) from public, anon, authenticated;
grant execute on function public._build_portal_visa_payload(uuid) to service_role;

create or replace function public._build_portal_profile_payload(p_student_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'firstName', s.first_name,
    'lastName', s.last_name,
    'nameAr', s.name_ar,
    'email', s.email,
    'phone', s.phone,
    'address', s.address,
    'countryCode', c.code,
    'countryNameFr', c.name_fr,
    'countryNameEn', c.name_en,
    'countryNameAr', c.name_ar,
    'levelCode', l.code,
    'levelNameFr', l.name_fr,
    'levelNameEn', l.name_en,
    'levelNameAr', l.name_ar,
    'passportLast3', case when s.passport_number is not null and char_length(s.passport_number) >= 3 then right(s.passport_number, 3) else null end,
    'passportExpiry', s.passport_expiry,
    'agencyContactText', public._portal_text_setting('student_portal_contact_text')
  )
  from public.students s
  join public.countries c on c.id = s.country_id
  join public.levels l on l.id = s.level_id
  where s.id = p_student_id;
$$;

revoke all on function public._build_portal_profile_payload(uuid) from public, anon, authenticated;
grant execute on function public._build_portal_profile_payload(uuid) to service_role;

-- 9. Public parameterless portal_* RPCs (authenticated only)
create or replace function public.portal_get_session()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student_id uuid;
  v_first_name text;
  v_must_change boolean;
begin
  v_student_id := public.require_active_portal_student(true);
  select first_name into v_first_name from public.students where id = v_student_id;
  select must_change_password into v_must_change from public.student_accounts where user_id = (select auth.uid());
  return jsonb_build_object(
    'firstName', v_first_name,
    'mustChangePassword', v_must_change,
    'allowFiles', public._portal_bool_setting('student_portal_allow_files'),
    'allowPayments', public._portal_bool_setting('student_portal_allow_payments'),
    'agencyContactText', public._portal_text_setting('student_portal_contact_text')
  );
end;
$$;

create or replace function public.portal_complete_password_change()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_active_portal_student(true);
  update public.student_accounts
  set must_change_password = false, last_sign_in_at = now()
  where user_id = (select auth.uid());
end;
$$;

create or replace function public.portal_get_home()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public._build_portal_home_payload(public.require_active_portal_student(false));
end;
$$;

create or replace function public.portal_get_documents()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public._build_portal_documents_payload(
    public.require_active_portal_student(false),
    public._portal_bool_setting('student_portal_allow_files')
  );
end;
$$;

create or replace function public.portal_get_applications()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public._build_portal_applications_payload(public.require_active_portal_student(false));
end;
$$;

create or replace function public.portal_get_visa()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public._build_portal_visa_payload(public.require_active_portal_student(false));
end;
$$;

create or replace function public.portal_get_profile()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public._build_portal_profile_payload(public.require_active_portal_student(false));
end;
$$;

revoke all on function public.portal_get_session() from public, anon;
revoke all on function public.portal_complete_password_change() from public, anon;
revoke all on function public.portal_get_home() from public, anon;
revoke all on function public.portal_get_documents() from public, anon;
revoke all on function public.portal_get_applications() from public, anon;
revoke all on function public.portal_get_visa() from public, anon;
revoke all on function public.portal_get_profile() from public, anon;

grant execute on function public.portal_get_session() to authenticated, service_role;
grant execute on function public.portal_complete_password_change() to authenticated, service_role;
grant execute on function public.portal_get_home() to authenticated, service_role;
grant execute on function public.portal_get_documents() to authenticated, service_role;
grant execute on function public.portal_get_applications() to authenticated, service_role;
grant execute on function public.portal_get_visa() to authenticated, service_role;
grant execute on function public.portal_get_profile() to authenticated, service_role;

-- 10. File access check RPC (service_role ONLY — called solely by GET /api/portal/files/[fileId])
create or replace function public.portal_get_file_access(p_user_id uuid, p_file_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_acc public.student_accounts%rowtype;
  v_student_status public.student_file_status;
  v_file record;
begin
  if not public._portal_bool_setting('student_portal_enabled') then return null; end if;
  if not public._portal_bool_setting('student_portal_allow_files') then return null; end if;
  if exists (select 1 from public.profiles where id = p_user_id) then return null; end if;

  select * into v_acc from public.student_accounts where user_id = p_user_id;
  if not found or not v_acc.is_active or v_acc.must_change_password then return null; end if;

  select status into v_student_status from public.students where id = v_acc.student_id;
  if not found or v_student_status = 'archived' then return null; end if;

  select df.storage_path, df.mime_type, df.original_name
  into v_file
  from public.document_files df
  join public.student_documents sd on sd.id = df.student_document_id
  join public.document_types dt on dt.id = sd.document_type_id
  where df.id = p_file_id
    and df.student_id = v_acc.student_id
    and sd.excluded_at is null
    and dt.is_sensitive = false;

  if not found then return null; end if;
  return jsonb_build_object(
    'storagePath', v_file.storage_path,
    'mimeType', v_file.mime_type,
    'originalName', v_file.original_name
  );
end;
$$;

revoke all on function public.portal_get_file_access(uuid, uuid) from public, anon, authenticated;
grant execute on function public.portal_get_file_access(uuid, uuid) to service_role;

-- 11. Staff preview RPC (exact same payload builders, logged to activity_log)
create or replace function public.staff_preview_student_portal(p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_active_staff()) then
    raise exception 'Forbidden';
  end if;
  if not exists (select 1 from public.students where id = p_student_id) then
    raise exception 'Student not found';
  end if;
  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, details)
  values ((select auth.uid()), 'file_view', 'student_portal_preview', p_student_id, p_student_id, jsonb_build_object('preview', true));

  return jsonb_build_object(
    'home', public._build_portal_home_payload(p_student_id),
    'documents', public._build_portal_documents_payload(p_student_id, public._portal_bool_setting('student_portal_allow_files')),
    'applications', public._build_portal_applications_payload(p_student_id),
    'visa', public._build_portal_visa_payload(p_student_id),
    'profile', public._build_portal_profile_payload(p_student_id)
  );
end;
$$;

revoke all on function public.staff_preview_student_portal(uuid) from public, anon;
grant execute on function public.staff_preview_student_portal(uuid) to authenticated, service_role;

-- 12. Helper RPC for security test suite: list all public tables (admin/service_role only)
create or replace function public._list_public_tables()
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not (select public.is_admin()) then
    raise exception 'Forbidden';
  end if;
  return array(
    select tablename::text from pg_tables where schemaname = 'public' order by tablename
  );
end;
$$;

revoke all on function public._list_public_tables() from public, anon, authenticated;
grant execute on function public._list_public_tables() to service_role;
