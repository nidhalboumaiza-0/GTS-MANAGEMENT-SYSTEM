-- Security fix: restrict record_ai_usage execution to service_role only (server-side usage recording)

drop function if exists public.record_ai_usage(text, text, integer, integer, integer, numeric, boolean);

create or replace function public.record_ai_usage(
  p_feature text,
  p_model text,
  p_input_tokens integer default 0,
  p_output_tokens integer default 0,
  p_cached_tokens integer default 0,
  p_cost_usd numeric default 0,
  p_off_topic boolean default false,
  p_user_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.ai_usage (
    user_id,
    feature,
    model,
    input_tokens,
    output_tokens,
    cached_tokens,
    cost_usd,
    off_topic
  )
  values (
    p_user_id,
    trim(p_feature),
    trim(p_model),
    greatest(coalesce(p_input_tokens, 0), 0),
    greatest(coalesce(p_output_tokens, 0), 0),
    greatest(coalesce(p_cached_tokens, 0), 0),
    greatest(coalesce(p_cost_usd, 0), 0),
    coalesce(p_off_topic, false)
  )
  returning id into v_id;

  perform public._check_and_log_ai_budget_thresholds(p_user_id);
  return v_id;
end;
$$;

revoke all on function public.record_ai_usage(text, text, integer, integer, integer, numeric, boolean, uuid) from public;
revoke all on function public.record_ai_usage(text, text, integer, integer, integer, numeric, boolean, uuid) from anon;
revoke all on function public.record_ai_usage(text, text, integer, integer, integer, numeric, boolean, uuid) from authenticated;
grant execute on function public.record_ai_usage(text, text, integer, integer, integer, numeric, boolean, uuid) to service_role;
