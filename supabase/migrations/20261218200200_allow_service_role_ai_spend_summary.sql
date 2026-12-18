-- Allow server background jobs (service_role) to read monthly AI spend summary
-- so budget pause and 80% warning notifications are enforced during cron runs.
create or replace function public.get_ai_monthly_spend_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month_start timestamptz := (date_trunc('month', now() at time zone 'Africa/Tunis') at time zone 'Africa/Tunis');
  v_budget numeric := public._read_ai_monthly_budget_usd();
  v_spent numeric := 0;
  v_calls bigint := 0;
begin
  if auth.role() <> 'service_role' and not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  select coalesce(sum(cost_usd), 0), count(*)
    into v_spent, v_calls
    from public.ai_usage
   where created_at >= v_month_start;

  return jsonb_build_object(
    'month_start', v_month_start,
    'budget_usd', v_budget,
    'spent_usd', round(v_spent, 6),
    'calls_count', v_calls
  );
end;
$$;

revoke all on function public.get_ai_monthly_spend_summary() from public;
grant execute on function public.get_ai_monthly_spend_summary() to authenticated, service_role;
