-- Enable required extensions in Supabase extensions schema
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Domain enums
create type public.staff_role as enum ('admin', 'employee');

create type public.student_file_status as enum ('open', 'completed', 'archived');

create type public.document_status as enum (
  'missing',
  'received',
  'to_translate',
  'translated',
  'validated',
  'rejected'
);

create type public.document_file_kind as enum ('original', 'translation');

-- Generic updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Normalise Latin (case/accents) and Arabic (alef, ya/alef maqsura, ta marbuta, diacritics, tatweel)
create or replace function public.normalize_search_text(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      translate(
        regexp_replace(
          lower(extensions.unaccent('extensions.unaccent', coalesce(input, ''))),
          '[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]+',
          '',
          'g'
        ),
        'أإآٱىة',
        'اااايه'
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;
