-- Module 17 review D1: lower default monthly AI budget from $25 to $10
-- ONLY if an admin has not changed it away from the original seeded default (25).
update public.app_settings
set value = '10'::jsonb,
    updated_at = now()
where key = 'ai_monthly_budget_usd'
  and (value = '25'::jsonb or value = '"25"'::jsonb);
