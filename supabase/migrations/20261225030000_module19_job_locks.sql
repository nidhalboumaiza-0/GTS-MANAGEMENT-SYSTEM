-- B4: Concurrency lock table and service_role-only RPCs for scheduled jobs.
-- Not applied to dev cloud database yet; ready for production deployment.

create table if not exists public.job_locks (
  job_name text primary key check (char_length(btrim(job_name)) > 0 and char_length(job_name) <= 64),
  owner_token text not null,
  locked_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.job_locks enable row level security;
-- No policies for anon/authenticated: only service_role reads/writes locks.

create or replace function public.try_acquire_job_lock(
  p_job_name text,
  p_owner_token text,
  p_ttl_seconds integer default 300
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_acquired boolean := false;
begin
  insert into public.job_locks (job_name, owner_token, locked_at, expires_at)
  values (
    p_job_name,
    p_owner_token,
    now(),
    now() + make_interval(secs => greatest(30, least(p_ttl_seconds, 1800)))
  )
  on conflict (job_name) do update
    set owner_token = excluded.owner_token,
        locked_at = now(),
        expires_at = excluded.expires_at
    where public.job_locks.expires_at <= now()
  returning true into v_acquired;

  return coalesce(v_acquired, false);
end;
$$;

create or replace function public.release_job_lock(
  p_job_name text,
  p_owner_token text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer := 0;
begin
  delete from public.job_locks
  where job_name = p_job_name
    and owner_token = p_owner_token;
  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.try_acquire_job_lock(text, text, integer) from public, anon, authenticated;
revoke all on function public.release_job_lock(text, text) from public, anon, authenticated;
grant execute on function public.try_acquire_job_lock(text, text, integer) to service_role;
grant execute on function public.release_job_lock(text, text) to service_role;
