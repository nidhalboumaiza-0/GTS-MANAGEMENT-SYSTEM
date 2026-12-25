-- Since 30 May 2026 a new Supabase project gives NO table right to the API roles
-- (https://supabase.com/changelog/45329). Without this file every screen answers
-- "permission denied" on a new project. RLS still decides which rows each person sees.

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tables closed on purpose: keep them closed.
revoke all on table public.student_credentials from authenticated;
revoke all on table public.job_locks from authenticated;
revoke update, delete on table public.activity_log from authenticated;

-- Visitors without login get nothing.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Functions: do not depend on the default rights of the project.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      )
  loop
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

grant execute on function
  public.build_student_search_text(text, text, text, text, text, text, text),
  public.extract_phone_digits(text),
  public.normalize_passport_token(text),
  public.normalize_phone_digits(text),
  public.normalize_search_text(text),
  public.recompute_student_file_status(uuid),
  public.recompute_student_status(uuid)
to authenticated;
