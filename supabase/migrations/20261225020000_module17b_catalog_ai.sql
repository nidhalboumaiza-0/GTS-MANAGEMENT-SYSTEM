-- Module 17B: AI help for the university catalog
-- 1. Stored translations of university details (FR / AR) with source SHA-256 hash
create table if not exists public.university_translations (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id) on delete cascade,
  locale text not null check (locale in ('fr', 'ar')),
  source_hash text not null,
  how_to_apply text,
  language_requirement text,
  required_documents text[],
  model text,
  translated_by uuid references public.profiles(id) on delete set null,
  translated_at timestamptz not null default now(),
  unique (university_id, locale)
);

create index if not exists idx_university_translations_university_id
  on public.university_translations (university_id);
create index if not exists idx_university_translations_translated_by
  on public.university_translations (translated_by)
  where translated_by is not null;

alter table public.university_translations enable row level security;

create policy university_translations_select_staff
  on public.university_translations for select to authenticated
  using ((select public.is_active_staff()));

create policy university_translations_insert_staff
  on public.university_translations for insert to authenticated
  with check ((select public.is_active_staff()));

create policy university_translations_update_staff
  on public.university_translations for update to authenticated
  using ((select public.is_active_staff()))
  with check ((select public.is_active_staff()));

create policy university_translations_delete_admin
  on public.university_translations for delete to authenticated
  using ((select public.is_admin()));

-- 2. Dismissed unknown sender domains ("Add this university" never comes back once dismissed)
create table if not exists public.dismissed_university_domains (
  domain text primary key,
  dismissed_by uuid references public.profiles(id) on delete set null,
  dismissed_at timestamptz not null default now()
);

create index if not exists idx_dismissed_university_domains_dismissed_by
  on public.dismissed_university_domains (dismissed_by)
  where dismissed_by is not null;

alter table public.dismissed_university_domains enable row level security;

create policy dismissed_university_domains_select_staff
  on public.dismissed_university_domains for select to authenticated
  using ((select public.is_active_staff()));

create policy dismissed_university_domains_insert_staff
  on public.dismissed_university_domains for insert to authenticated
  with check ((select public.is_active_staff()));

create policy dismissed_university_domains_delete_admin
  on public.dismissed_university_domains for delete to authenticated
  using ((select public.is_admin()));
