-- Module 11: Student application email credentials (AES-256-GCM at rest, server-only access)

create table public.student_credentials (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.students(id) on delete cascade,
  email text not null check (btrim(email) <> ''),
  encrypted_password text not null check (btrim(encrypted_password) <> ''),
  iv text not null check (btrim(iv) <> ''),
  auth_tag text not null check (btrim(auth_tag) <> ''),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index idx_student_credentials_updated_by on public.student_credentials (updated_by);

-- Strict server-only access: RLS enabled with zero policies for authenticated/anon users.
alter table public.student_credentials enable row level security;
revoke all on table public.student_credentials from anon, authenticated;

-- 1. Safe summary (never returns ciphertext/iv/auth_tag) for initial page load
create or replace function public.get_student_credential_summary(p_student_id uuid)
returns table (
  has_credentials boolean,
  email text,
  updated_at timestamptz,
  updated_by uuid,
  updated_by_name text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  return query
  select
    true as has_credentials,
    sc.email,
    sc.updated_at,
    sc.updated_by,
    p.full_name as updated_by_name
  from public.student_credentials sc
  left join public.profiles p on p.id = sc.updated_by
  where sc.student_id = p_student_id
  limit 1;
end;
$$;

-- 2. Read encrypted credentials for reveal/copy (any active staff) and log view without secrets
create or replace function public.read_student_credential_encrypted(p_student_id uuid)
returns table (
  email text,
  encrypted_password text,
  iv text,
  auth_tag text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cred record;
  v_student_name text;
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  select sc.id, sc.email, sc.encrypted_password, sc.iv, sc.auth_tag
  into v_cred
  from public.student_credentials sc
  where sc.student_id = p_student_id;

  if not found then
    raise exception 'Credentials not found';
  end if;

  select btrim(s.first_name || ' ' || s.last_name)
  into v_student_name
  from public.students s
  where s.id = p_student_id;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    'student_credentials_viewed',
    'student_credentials',
    v_cred.id,
    p_student_id,
    '{}'::jsonb,
    jsonb_build_object('student_name', coalesce(v_student_name, ''))
  );

  return query
  select v_cred.email, v_cred.encrypted_password, v_cred.iv, v_cred.auth_tag;
end;
$$;

-- 3. Upsert encrypted credentials (any active staff) and log set/change without secrets
create or replace function public.upsert_student_credential(
  p_student_id uuid,
  p_email text,
  p_encrypted_password text,
  p_iv text,
  p_auth_tag text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_clean_email text := btrim(coalesce(p_email, ''));
  v_student_name text;
  v_current_app_email text;
  v_existing_id uuid;
  v_cred_id uuid;
  v_action text;
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  if v_clean_email = ''
    or btrim(coalesce(p_encrypted_password, '')) = ''
    or btrim(coalesce(p_iv, '')) = ''
    or btrim(coalesce(p_auth_tag, '')) = '' then
    raise exception 'Invalid credentials payload';
  end if;

  select btrim(s.first_name || ' ' || s.last_name), s.application_email
  into v_student_name, v_current_app_email
  from public.students s
  where s.id = p_student_id;

  if not found then
    raise exception 'Student not found';
  end if;

  select sc.id into v_existing_id
  from public.student_credentials sc
  where sc.student_id = p_student_id;

  v_action := case
    when v_existing_id is null then 'student_credentials_set'
    else 'student_credentials_changed'
  end;

  insert into public.student_credentials (
    student_id,
    email,
    encrypted_password,
    iv,
    auth_tag,
    updated_by,
    updated_at
  )
  values (
    p_student_id,
    v_clean_email,
    p_encrypted_password,
    p_iv,
    p_auth_tag,
    v_uid,
    now()
  )
  on conflict (student_id) do update
  set
    email = excluded.email,
    encrypted_password = excluded.encrypted_password,
    iv = excluded.iv,
    auth_tag = excluded.auth_tag,
    updated_by = excluded.updated_by,
    updated_at = now()
  returning id into v_cred_id;

  if v_current_app_email is distinct from v_clean_email then
    update public.students
    set application_email = v_clean_email, updated_at = now()
    where id = p_student_id;
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    v_action,
    'student_credentials',
    v_cred_id,
    p_student_id,
    '{}'::jsonb,
    jsonb_build_object('student_name', coalesce(v_student_name, ''))
  );

  return v_cred_id;
end;
$$;

revoke all on function public.get_student_credential_summary(uuid) from public;
grant execute on function public.get_student_credential_summary(uuid) to authenticated;

revoke all on function public.read_student_credential_encrypted(uuid) from public;
grant execute on function public.read_student_credential_encrypted(uuid) to authenticated;

revoke all on function public.upsert_student_credential(uuid, text, text, text, text) from public;
grant execute on function public.upsert_student_credential(uuid, text, text, text, text) to authenticated;
