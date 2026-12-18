-- Module 13B: Claude models, cached token tracking, estimated cost, off-topic flag, and monthly AI budget

alter table public.ai_usage
  add column if not exists cached_tokens integer not null default 0 check (cached_tokens >= 0),
  add column if not exists cost_usd numeric(12, 6) not null default 0 check (cost_usd >= 0),
  add column if not exists off_topic boolean not null default false;

create index if not exists ai_usage_feature_created_idx
  on public.ai_usage (feature, created_at desc);

insert into public.app_settings (key, value)
values ('ai_monthly_budget_usd', '25'::jsonb)
on conflict (key) do nothing;

create or replace function public._read_ai_monthly_budget_usd()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select case
        when (value #>> '{}') ~ '^[0-9]+(\.[0-9]+)?$'
          then (value #>> '{}')::numeric
        else 25::numeric
      end
      from public.app_settings
      where key = 'ai_monthly_budget_usd'
      limit 1
    ),
    25::numeric
  );
$$;

revoke all on function public._read_ai_monthly_budget_usd() from public;

create or replace function public._check_and_log_ai_budget_thresholds(
  p_actor_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month_start timestamptz := (date_trunc('month', now() at time zone 'Africa/Tunis') at time zone 'Africa/Tunis');
  v_budget numeric := public._read_ai_monthly_budget_usd();
  v_spent numeric;
  v_pct numeric;
begin
  if v_budget <= 0 then
    v_pct := 100;
  else
    select coalesce(sum(cost_usd), 0)
      into v_spent
      from public.ai_usage
     where created_at >= v_month_start;
    v_pct := (v_spent / v_budget) * 100;
  end if;

  if v_pct >= 80 and not exists (
    select 1 from public.activity_log
     where action = 'ai_budget_warning_80' and created_at >= v_month_start
  ) then
    insert into public.activity_log (actor_id, action, entity, entity_id, details)
    values (
      p_actor_id,
      'ai_budget_warning_80',
      'app_settings',
      null,
      jsonb_build_object('budget_usd', v_budget, 'spent_usd', coalesce(v_spent, 0), 'percent', round(v_pct, 1))
    );
  end if;

  if v_pct >= 100 and not exists (
    select 1 from public.activity_log
     where action = 'ai_budget_paused_100' and created_at >= v_month_start
  ) then
    insert into public.activity_log (actor_id, action, entity, entity_id, details)
    values (
      p_actor_id,
      'ai_budget_paused_100',
      'app_settings',
      null,
      jsonb_build_object('budget_usd', v_budget, 'spent_usd', coalesce(v_spent, 0), 'percent', round(v_pct, 1))
    );
  end if;
end;
$$;

revoke all on function public._check_and_log_ai_budget_thresholds(uuid) from public;

drop function if exists public.record_ai_usage(text, text, integer, integer);

create or replace function public.record_ai_usage(
  p_feature text,
  p_model text,
  p_input_tokens integer default 0,
  p_output_tokens integer default 0,
  p_cached_tokens integer default 0,
  p_cost_usd numeric default 0,
  p_off_topic boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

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
    v_uid,
    trim(p_feature),
    trim(p_model),
    greatest(coalesce(p_input_tokens, 0), 0),
    greatest(coalesce(p_output_tokens, 0), 0),
    greatest(coalesce(p_cached_tokens, 0), 0),
    greatest(coalesce(p_cost_usd, 0), 0),
    coalesce(p_off_topic, false)
  )
  returning id into v_id;

  perform public._check_and_log_ai_budget_thresholds(v_uid);
  return v_id;
end;
$$;

revoke all on function public.record_ai_usage(text, text, integer, integer, integer, numeric, boolean) from public;
grant execute on function public.record_ai_usage(text, text, integer, integer, integer, numeric, boolean) to authenticated;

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
  if not public.is_active_staff() then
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
grant execute on function public.get_ai_monthly_spend_summary() to authenticated;

create or replace function public.get_admin_ai_usage_summary(
  p_month text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month_date date;
  v_month_start timestamptz;
  v_month_end timestamptz;
  v_budget numeric := public._read_ai_monthly_budget_usd();
  v_totals jsonb;
  v_by_day jsonb;
  v_by_feature jsonb;
  v_by_model jsonb;
  v_by_user jsonb;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  if p_month is not null and p_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    v_month_date := to_date(p_month || '-01', 'YYYY-MM-DD');
  else
    v_month_date := date_trunc('month', now() at time zone 'Africa/Tunis')::date;
  end if;

  v_month_start := (v_month_date::timestamp at time zone 'Africa/Tunis');
  v_month_end := ((v_month_date + interval '1 month')::timestamp at time zone 'Africa/Tunis');

  select jsonb_build_object(
    'cost_usd', coalesce(round(sum(cost_usd), 6), 0),
    'calls_count', count(*),
    'input_tokens', coalesce(sum(input_tokens), 0),
    'output_tokens', coalesce(sum(output_tokens), 0),
    'cached_tokens', coalesce(sum(cached_tokens), 0),
    'off_topic_count', count(*) filter (where off_topic)
  )
  into v_totals
  from public.ai_usage
  where created_at >= v_month_start and created_at < v_month_end;

  select coalesce(jsonb_agg(row_to_json(t) order by t.day asc), '[]'::jsonb)
  into v_by_day
  from (
    select
      to_char((created_at at time zone 'Africa/Tunis')::date, 'YYYY-MM-DD') as day,
      count(*) as calls_count,
      round(sum(cost_usd), 6) as cost_usd,
      sum(input_tokens) as input_tokens,
      sum(output_tokens) as output_tokens,
      sum(cached_tokens) as cached_tokens
    from public.ai_usage
    where created_at >= v_month_start and created_at < v_month_end
    group by 1
  ) t;

  select coalesce(jsonb_agg(row_to_json(t) order by t.cost_usd desc, t.calls_count desc), '[]'::jsonb)
  into v_by_feature
  from (
    select
      feature,
      count(*) as calls_count,
      round(sum(cost_usd), 6) as cost_usd,
      sum(input_tokens) as input_tokens,
      sum(output_tokens) as output_tokens,
      sum(cached_tokens) as cached_tokens
    from public.ai_usage
    where created_at >= v_month_start and created_at < v_month_end
    group by feature
  ) t;

  select coalesce(jsonb_agg(row_to_json(t) order by t.cost_usd desc, t.calls_count desc), '[]'::jsonb)
  into v_by_model
  from (
    select
      model,
      count(*) as calls_count,
      round(sum(cost_usd), 6) as cost_usd,
      sum(input_tokens) as input_tokens,
      sum(output_tokens) as output_tokens,
      sum(cached_tokens) as cached_tokens
    from public.ai_usage
    where created_at >= v_month_start and created_at < v_month_end
    group by model
  ) t;

  select coalesce(jsonb_agg(row_to_json(t) order by t.cost_usd desc, t.calls_count desc), '[]'::jsonb)
  into v_by_user
  from (
    select
      u.user_id,
      p.full_name,
      p.role,
      count(*) as calls_count,
      count(*) filter (where u.off_topic) as off_topic_count,
      sum(u.input_tokens) as input_tokens,
      sum(u.output_tokens) as output_tokens,
      sum(u.cached_tokens) as cached_tokens,
      round(sum(u.cost_usd), 6) as cost_usd
    from public.ai_usage u
    left join public.profiles p on p.id = u.user_id
    where u.created_at >= v_month_start and u.created_at < v_month_end
    group by u.user_id, p.full_name, p.role
  ) t;

  return jsonb_build_object(
    'month', to_char(v_month_date, 'YYYY-MM'),
    'budget_usd', v_budget,
    'totals', v_totals,
    'by_day', v_by_day,
    'by_feature', v_by_feature,
    'by_model', v_by_model,
    'by_user', v_by_user
  );
end;
$$;

revoke all on function public.get_admin_ai_usage_summary(text) from public;
grant execute on function public.get_admin_ai_usage_summary(text) to authenticated;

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
    'student_photo_deleted',
    'ai_budget_warning_80',
    'ai_budget_paused_100',
    'ai_budget_resumed'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_action in ('university_import', 'university_merge', 'ai_budget_resumed') and not public.is_admin() then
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
