# Universities Feature

Shared catalog of universities, schools, application platforms, and study fields (`37` managed study fields and `272` source aliases), plus the **University Explorer** and admin import/report/merge tools.

## Public Entry Points
- `index.ts` — exports Explorer & admin components, Server Actions, types, and importer helpers.
- `queries.ts` & `queries-explorer.ts` (`server-only`) — server queries for country explorer, university detail, specialty catalog, compare, favourites, reports, and study fields.
- `importer.ts` — shared idempotent JSON importer used by both `scripts/import-universities.ts` and the admin import preview/apply UI.

## Tables
- `study_fields`, `study_field_aliases`
- `universities`, `university_levels`, `university_study_fields`, `university_programs`, `university_document_types`
- `university_favourites` (private per user), `university_reports`
