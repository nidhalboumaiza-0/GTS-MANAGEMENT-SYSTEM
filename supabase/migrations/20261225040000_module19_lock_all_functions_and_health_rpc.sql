-- Module 19 fixes (Points 2, 7, 8):
-- 1) Default setting email_sync_start_days = 30
-- 2) Admin-only SQL aggregation RPC get_admin_system_health_totals (avoids 1,000-row API cap)
-- 3) Revoke EXECUTE from PUBLIC and anon on EVERY non-extension function in public schema
-- 4) Lock down internal _* helper functions from authenticated when only called by SECURITY DEFINER
-- 5) Alter default privileges so future functions start closed to PUBLIC and anon
-- NOT applied to cloud dev database qefnicuuhtnakbuiujuq; tested on LOCAL Postgres 17 only.

insert into public.app_settings (key, value)
values ('email_sync_start_days', '30'::jsonb)
on conflict (key) do nothing;

create or replace function public.get_admin_system_health_totals(
  p_start timestamptz,
  p_end timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_spend_usd numeric := 0;
  v_voice_seconds bigint := 0;
  v_doc_count bigint := 0;
  v_doc_bytes bigint := 0;
  v_tpl_count bigint := 0;
  v_tpl_bytes bigint := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'Forbidden';
  end if;

  select coalesce(sum(cost_usd), 0)
    into v_spend_usd
    from public.ai_usage
   where created_at >= p_start
     and created_at < p_end;

  select coalesce(sum(input_tokens), 0)
    into v_voice_seconds
    from public.ai_usage
   where feature = 'voice_transcribe'
     and created_at >= p_start
     and created_at < p_end;

  select count(*), coalesce(sum(size), 0)
    into v_doc_count, v_doc_bytes
    from public.document_files;

  select count(*), coalesce(sum(file_size), 0)
    into v_tpl_count, v_tpl_bytes
    from public.pdf_form_templates;

  return jsonb_build_object(
    'spend_usd', v_spend_usd,
    'voice_seconds', v_voice_seconds,
    'doc_count', v_doc_count,
    'doc_bytes', v_doc_bytes,
    'tpl_count', v_tpl_count,
    'tpl_bytes', v_tpl_bytes
  );
end;
$$;

-- Close every non-extension function in public schema to PUBLIC and anon.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (
        select 1
        from pg_depend d
        where d.classid = 'pg_proc'::regclass
          and d.objid = p.oid
          and d.deptype = 'e'
      )
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);

    -- Internal budget helpers are only called from SECURITY DEFINER functions/service_role paths.
    if r.proname in (
      '_check_and_log_ai_budget_thresholds',
      '_read_ai_monthly_budget_usd'
    ) then
      execute format('revoke execute on function %s from authenticated', r.sig);
      execute format('grant execute on function %s to service_role', r.sig);
    end if;
  end loop;
end $$;

grant execute on function public.get_admin_system_health_totals(timestamptz, timestamptz) to authenticated, service_role;

-- Future functions created in public start closed to PUBLIC and anon.
-- Global revoke is required in PostgreSQL because built-in PUBLIC execute is global
-- and cannot be overridden by a schema-only ALTER DEFAULT PRIVILEGES statement.
do $$
declare
  v_role text;
begin
  foreach v_role in array array['postgres', 'supabase_admin'] loop
    if exists (select 1 from pg_roles where rolname = v_role)
       and (current_user = v_role or pg_has_role(current_user, v_role, 'MEMBER')) then
      execute format('alter default privileges for role %I revoke execute on functions from public', v_role);
      execute format('alter default privileges for role %I in schema public revoke execute on functions from public, anon', v_role);
    end if;
  end loop;
end $$;
