-- Replace partial dedupe index with full unique constraint (NULLS DISTINCT allows multiple nulls)
-- so PostgREST/Supabase upsert ON CONFLICT (user_id, dedupe_key) works natively.
drop index if exists public.notifications_user_dedupe_uidx;

alter table public.notifications
  drop constraint if exists notifications_user_dedupe_key;

alter table public.notifications
  add constraint notifications_user_dedupe_key unique (user_id, dedupe_key);
