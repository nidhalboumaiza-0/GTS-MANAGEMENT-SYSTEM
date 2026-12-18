-- Module 13: AI foundation (usage tracking, RLS, daily quota support)

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  feature text not null check (char_length(trim(feature)) between 1 and 80),
  model text not null check (char_length(trim(model)) between 1 and 120),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  created_at timestamptz not null default now()
);

create index ai_usage_user_created_idx
  on public.ai_usage (user_id, created_at desc);

create index ai_usage_created_idx
  on public.ai_usage (created_at desc);

alter table public.ai_usage enable row level security;

-- Admin reads all usage; active staff read only their own usage.
-- No INSERT/UPDATE/DELETE policies: nobody edits usage records directly.
create policy ai_usage_select_staff
  on public.ai_usage for select
  to authenticated
  using (
    public.is_admin()
    or (public.is_active_staff() and user_id = (select auth.uid()))
  );

-- Security-definer helper for user-initiated AI calls: derives actor from auth.uid().
create or replace function public.record_ai_usage(
  p_feature text,
  p_model text,
  p_input_tokens integer default 0,
  p_output_tokens integer default 0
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

  insert into public.ai_usage (user_id, feature, model, input_tokens, output_tokens)
  values (
    v_uid,
    trim(p_feature),
    trim(p_model),
    greatest(coalesce(p_input_tokens, 0), 0),
    greatest(coalesce(p_output_tokens, 0), 0)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_ai_usage(text, text, integer, integer) from public;
grant execute on function public.record_ai_usage(text, text, integer, integer) to authenticated;

-- Ensure ai_daily_limit_per_user default exists in app_settings without overwriting admin config.
insert into public.app_settings (key, value)
values ('ai_daily_limit_per_user', '50'::jsonb)
on conflict (key) do nothing;
