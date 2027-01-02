# Universities Feature

Shared catalog of universities, schools, application platforms, and study fields (`37` academic + `6` vocational study fields), plus the **University Explorer** and admin import/report/merge tools. Training centres live in `public.universities` with `kind = 'training_center'` and are strictly excluded from all University Explorer queries and screens (see `src/features/training-centres/README.md`).

## Public Entry Points
- `index.ts` — exports Explorer & admin components, Server Actions, types, and importer helpers (`FavouriteButton`, `ReportOutdatedDialog`, `UniversityTranslationCard` are reused by `training-centres`).
- `queries.ts` & `queries-explorer.ts` (`server-only`) — server queries for country explorer, university detail, specialty catalog, compare, favourites, reports, and study fields.
- `importer.ts` — shared idempotent JSON importer for universities.
- `training-importer.ts` — idempotent importer for `supabase/data/training_centers_all_countries.json` (used by `scripts/import-training-centers.ts`). Skips rows where `edited_by_human = true` and keeps tuition strictly out of application fee columns.

## Tables
- `study_fields`, `study_field_aliases`
- `universities`, `training_center_details`, `university_levels`, `university_study_fields`, `university_programs`, `university_document_types`
- `university_favourites` (private per user), `university_reports`
