-- Idempotent Phase 1 configuration seed (safe for development & initial setup)

-- Countries (7 agency countries)
insert into public.countries (code, name_fr, name_en, name_ar, is_active, sort_order)
values
  ('fr', 'France', 'France', 'فرنسا', true, 1),
  ('es', 'Espagne', 'Spain', 'إسبانيا', true, 2),
  ('it', 'Italie', 'Italy', 'إيطاليا', true, 3),
  ('ro', 'Roumanie', 'Romania', 'رومانيا', true, 4),
  ('ch', 'Suisse', 'Switzerland', 'سويسرا', true, 5),
  ('de', 'Allemagne', 'Germany', 'ألمانيا', true, 6),
  ('pt', 'Portugal', 'Portugal', 'البرتغال', true, 7)
on conflict (code) do update set
  name_fr = excluded.name_fr,
  name_en = excluded.name_en,
  name_ar = excluded.name_ar,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order;

-- Study levels (4 agency levels)
insert into public.levels (code, name_fr, name_en, name_ar, is_active, sort_order)
values
  ('licence', 'Licence', 'Bachelor', 'إجازة', true, 1),
  ('master', 'Master', 'Master', 'ماجستير', true, 2),
  ('ingenieur', 'Ingénieur', 'Engineering', 'هندسة', true, 3),
  ('doctorat', 'Doctorat', 'Doctorate', 'دكتوراه', true, 4)
on conflict (code) do update set
  name_fr = excluded.name_fr,
  name_en = excluded.name_en,
  name_ar = excluded.name_ar,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order;

-- Document types
insert into public.document_types (code, name_fr, name_en, name_ar, is_active, sort_order)
values
  ('baccalaureate', 'Diplôme du Baccalauréat', 'Baccalaureate diploma', 'شهادة البكالوريا', true, 1),
  ('id_card', 'Carte d''identité nationale', 'National ID card', 'بطاقة التعريف الوطنية', true, 2),
  ('passport', 'Passeport', 'Passport', 'جواز السفر', true, 3),
  ('licence_diploma', 'Diplôme de Licence', 'Bachelor diploma', 'شهادة الإجازة', true, 4)
on conflict (code) do update set
  name_fr = excluded.name_fr,
  name_en = excluded.name_en,
  name_ar = excluded.name_ar,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order;

-- Requirements: Baccalaureate, ID card, Passport for Licence & Master in initial 5 countries
insert into public.requirements (country_id, level_id, document_type_id, needs_translation)
select c.id, l.id, dt.id, false
from public.countries c
cross join public.levels l
cross join public.document_types dt
where c.code in ('fr', 'es', 'it', 'ro', 'ch')
  and l.code in ('licence', 'master')
  and dt.code in ('baccalaureate', 'id_card', 'passport')
on conflict (country_id, level_id, document_type_id) do update set
  needs_translation = excluded.needs_translation;

-- Plus Licence diploma with translation for Master in initial 5 countries
insert into public.requirements (country_id, level_id, document_type_id, needs_translation)
select c.id, l.id, dt.id, true
from public.countries c
join public.levels l on l.code = 'master'
join public.document_types dt on dt.code = 'licence_diploma'
where c.code in ('fr', 'es', 'it', 'ro', 'ch')
on conflict (country_id, level_id, document_type_id) do update set
  needs_translation = excluded.needs_translation;

-- Default application settings
insert into public.app_settings (key, value)
values
  ('summary_language', '"ar"'::jsonb),
  ('email_retention_months', '12'::jsonb),
  ('ai_daily_limit_per_user', '50'::jsonb),
  ('passport_expiry_warning_months', '6'::jsonb)
on conflict (key) do nothing;
