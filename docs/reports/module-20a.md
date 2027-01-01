# Module 20A Report — Training Centres (Database, Import, Isolation)

Date: 2027-01-01  
Branch: `master`  
Development database: `qefnicuuhtnakbuiujuq`

## 1. Summary

Added vocational training centres (*centres de formation*) into the existing `public.universities` catalogue using `kind = 'training_center'`, with no parallel `training_centers` or applications table and no UI changes. Created the 1:1 `public.training_center_details` table with RLS mirroring its parent, extended `public.university_programs` with 8 nullable vocational columns, added level `formation_pro` (with no seeded required documents) and 6 vocational study fields (FR/EN/AR), isolated every university-only reader and SQL function, copied `training_centers_all_countries.json` unchanged into `supabase/data/`, and ran an idempotent import (243 centres, 870 programmes, 0 problems, 0 unmapped labels).

## 2. Files Created, Changed, and Migrations Added

### Migration
- `supabase/migrations/20270101150000_module20a_training_centers.sql`
  - Extended `public.universities` `kind` check constraint with `'training_center'`.
  - Created `public.training_center_details` (PK `university_id` FK `on delete cascade`, `related_university_id` FK `on delete set null` + index, `updated_at` trigger, `enforce_training_center_kind()` trigger, RLS, explicit GRANTs).
  - Added nullable columns to `public.university_programs`: `diploma_name`, `tuition_text`, `duration_months`, `eqf_level`, `is_apprenticeship`, `intake_months`, `application_deadline_text`, `source_key` + partial unique index `(university_id, source_key) where source_key is not null`.
  - Inserted level `formation_pro` (`sort_order = 5`, no requirements seeded).
  - Inserted 6 study fields (`sort_order` 38–43): `culinary_arts`, `beauty_hairdressing`, `logistics_transport`, `construction_trades`, `automotive_mechanics`, `aviation_airport`.
  - Updated `public.search_catalog_for_assistant` with `and u.kind <> 'training_center'`.

### Source Data
- `supabase/data/training_centers_all_countries.json` (exact hash-verified copy of `C:\Users\Nidhal\Downloads\training_centers_all_countries.json`).

### Importer & Constants
- `src/features/universities/catalog-kinds.ts` (shared constants: `TRAINING_CENTER_KIND`, `UNIVERSITY_CATALOG_KINDS`, `APPLICATION_UNIVERSITY_KINDS`, `ALL_CATALOG_KINDS`, `FORMATION_PRO_LEVEL_CODE`, helpers).
- `src/features/universities/training-domain-map.ts` (complete case-insensitive domain map).
- `src/features/universities/training-parsers.ts` (Zod validation and all JSON irregularity normalisers).
- `src/features/universities/training-importer-persist.ts` (paged reads, diffing, DB payload builders keeping tuition strictly out of application fee columns).
- `src/features/universities/training-importer.ts` (idempotent orchestration, `edited_by_human` skip, disappeared-programme reporting, PT polytechnic linking).
- `scripts/import-training-centers.ts` (`--dry-run`, `--file`, `--yes`, `confirmTargetSupabase`).

### Isolation Changes
- `src/features/universities/index.ts`
- `src/features/universities/queries-helpers.ts`
- `src/features/universities/queries-explorer.ts`
- `src/features/universities/queries.ts`
- `src/features/universities/importer.ts`
- `src/features/universities/ai-actions.ts`
- `src/features/universities/draft-extras-persistence.ts`
- `src/features/applications/queries-helpers.ts`
- `src/features/applications/queries-suggested.ts`
- `src/features/applications/queries.ts`
- `src/features/applications/catalog-actions.ts`
- `src/features/students/queries.ts`
- `src/features/students/search-actions.ts`
- `src/features/students/search-queries-helpers.ts`
- `src/features/emails/domain-sets.ts`
- `src/features/emails/actions.ts`
- `src/features/emails/sync.ts`
- `src/features/super-admin/analytics-queries.ts`
- `src/features/statistics/queries.ts`
- `src/features/visa-scholarships/queries.ts`
- `src/features/visa-scholarships/importer-shared.ts`

### Docs & Tests
- `docs/SPEC.md` (added Module 20A–20E and two open questions in A11).
- `tests/unit/training-importer.test.ts` (11 unit tests).
- `tests/rls/training-centers-module20a.test.ts` (4 live RLS & trigger tests).
- `docs/reports/module-20a.md` (this report).

### Catalogue Reader Isolation Table

| Reader / Function | File | Decision |
|---|---|---|
| `getExplorerHome` | `src/features/universities/queries-explorer.ts` | Universities only (`neq("kind", TRAINING_CENTER_KIND)`) |
| `buildFilteredCountryQuery` | `src/features/universities/queries-explorer.ts` | Universities only |
| `getCountryUniversities` (city/region) | `src/features/universities/queries-explorer.ts` | Universities only |
| `getStudyFieldsIndex` | `src/features/universities/queries-explorer.ts` | Universities only |
| `getSpecialtyCatalog` | `src/features/universities/queries-explorer.ts` | Universities only |
| `getUniversityDetail` | `src/features/universities/queries.ts` | Universities only |
| `getFavouriteUniversities` | `src/features/universities/queries.ts` | Universities only |
| `getCompareUniversitiesData` (picker) | `src/features/universities/queries.ts` | Universities only |
| `getUniversityPickerOptions` | `src/features/universities/queries.ts` | Universities only |
| `getUniversityReportsAdmin` | `src/features/universities/queries.ts` | Both (shows existing report target names) |
| `fetchCatalogReferences` (`levels`) | `src/features/universities/queries-helpers.ts` | Excludes `formation_pro` |
| `loadImportContext` (university importer) | `src/features/universities/importer.ts` | Universities only |
| `extractUniversityFromTextAction` (`levels`) | `src/features/universities/ai-actions.ts` | Excludes `formation_pro` |
| `persistDraftExtras` (`levels`) | `src/features/universities/draft-extras-persistence.ts` | Excludes `formation_pro` |
| `fetchCascadeCountryCatalog` | `src/features/applications/queries-helpers.ts` | Universities & schools only (`in("kind", APPLICATION_UNIVERSITY_KINDS)`) |
| `fetchPlatforms` | `src/features/applications/queries-helpers.ts` | Platforms only (`eq("kind", "platform")`) |
| `buildSuggestedUniversities` | `src/features/applications/queries-suggested.ts` | Universities & schools only |
| `getStudentApplicationsData` (existing apps) | `src/features/applications/queries.ts` | Both (displays any existing application) |
| `fetchRefs` (`levels`) | `src/features/applications/queries.ts` | Excludes `formation_pro` |
| `getCascadeUniversitiesForCountryAction` (`levels`) | `src/features/applications/catalog-actions.ts` | Excludes `formation_pro` |
| `runUniversitiesHitQuery` (command palette) | `src/features/students/search-actions.ts` | Universities only |
| `fetchStudentsSearchBundle` (list filter) | `src/features/students/search-queries-helpers.ts` | Universities only; excludes `formation_pro` from filter options |
| `getStudentFormOptions` (`levels`) | `src/features/students/queries.ts` | Excludes `formation_pro` until 20C |
| `loadUniversityDomainSets` | `src/features/emails/domain-sets.ts` | Universities only |
| `findMatchingAppForAssign` | `src/features/emails/actions.ts` | Universities only |
| `loadMatchingLookups` | `src/features/emails/sync.ts` | Universities only |
| `fetchExtraPlatformRows` (catalog count) | `src/features/super-admin/analytics-queries.ts` | Universities only |
| `fetchFilterOptions` (`levels`) | `src/features/statistics/queries.ts` | Excludes `formation_pro` |
| `fetchCommonRefs` / `loadImportRefContext` | `src/features/visa-scholarships/{queries,importer-shared}.ts` | Universities only |
| `search_catalog_for_assistant` (SQL) | `supabase/migrations/20270101150000_module20a_training_centers.sql` | Universities only (`u.kind <> 'training_center'`) |
| Application/stats/portal joins on `applications.university_id` (SQL) | `get_university_agency_stats`, dashboard/statistics/portal RPCs | Both (existing applications always display) |
| `suggestions-queries.ts` / `suggestions-apply.ts` | `src/features/universities/` | Both / by explicit entity ID |
| `notes-builder.ts`, `queries-to-check.ts`, `pdf-forms/*` | `assistant`, `emails`, `pdf-forms` | Both (read existing `applications`) |

### Files Over 250 Lines
None of the new files created in Module 20A exceed 250 lines.

## 3. Commands Run & Real Results

- `npx --no-install supabase db push --remote --yes`: **Exit 0** — applied `20270101150000_module20a_training_centers.sql` to `qefnicuuhtnakbuiujuq`.
- `npm run db:types`: **Failed (HTTP 403)** — local Supabase CLI account lacks Management API access to `qefnicuuhtnakbuiujuq` (known pre-existing issue; `database.types.ts` was NOT edited by hand).
- `npx tsx scripts/import-training-centers.ts --dry-run`: **Exit 0** — 243 centres, 870 programmes, 0 problems, 0 unmapped labels, 3 PT related universities matched.
- `npx tsx scripts/import-training-centers.ts --yes` (Run 1): **Exit 0** — `created: 243, updated: 0, unchanged: 0, programmesCreated: 870, programmesUpdated: 0, programmesUnchanged: 0, unmappedLabels: [], problems: []`.
- `npx tsx scripts/import-training-centers.ts --yes` (Run 2): **Exit 0** — `created: 0, updated: 0, unchanged: 243, programmesCreated: 0, programmesUpdated: 0, programmesUnchanged: 870, unmappedLabels: [], problems: []`.
- `npx eslint --max-warnings 0 ...` (all touched/created files): **Exit 0** (0 errors, 0 warnings).
- `npm run typecheck`: **Exit 0** (`tsc --noEmit` clean).
- `npx vitest run tests/unit/training-importer.test.ts`: **11/11 passed**.
- `npx vitest run tests/unit/sql-audit-regression.test.ts`: **3/3 passed**.
- `npx vitest run tests/rls/training-centers-module20a.test.ts`: **4/4 passed**.
- `npx vitest run tests/rls/universities-module8b.test.ts`: **4/4 passed**.
- Assistant RPC live check (`search_catalog_for_assistant`): `ABB Technikerschule` → **0 hits**, `Bordeaux` → **2 hits**.
- `npm run build`: **Exit 0** — compiled successfully in 91s, TypeScript finished in 12.4s, 156/156 pages generated.

### Pre- vs Post-Import University Regression

| Metric | Pre-import | Post-import (univ-only) |
|---|---|---|
| Total rows in `universities` | 415 (`412` university, `3` platform) | 658 (`412` university, `3` platform, `243` training_center) |
| Active per country | FR 76, DE 97, IT 66, ES 52, PT 34, RO 52, CH 38 | FR 76, DE 97, IT 66, ES 52, PT 34, RO 52, CH 38 |
| Doctorate per country | FR 73, DE 95, IT 65, ES 52, PT 30, RO 47, CH 26 | FR 73, DE 95, IT 65, ES 52, PT 30, RO 47, CH 26 |
| Training centres with `default_fee_amount` | — | **0** |
| Training programmes with `fee_amount` | — | **0** |
| Training programmes with `tuition_text` | — | **398** (472 null) |

Note on specialty counts: the initial pre-import ad-hoc script did not paginate `university_study_fields` past 1,000 rows, so the paged post-import university-only count verified zero leakage across all 37 existing study fields and zero occurrences of the 6 new vocational fields (`culinary_arts`, `beauty_hairdressing`, `logistics_transport`, `construction_trades`, `automotive_mechanics`, `aviation_airport`) on university rows.

## 4. "Done When" Checklist

- [x] 243 centres imported: FR 36, DE 37, IT 29, ES 35, PT 40, RO 35, CH 31 (import output)
- [x] 870 programmes imported, 0 unmapped labels, 0 problems (import output)
- [x] Student visa: 94 yes, 51 no, 98 unclear. Non-EU students: 47 yes, 28 no, 168 unclear (import output)
- [x] Second import gives 0 created, 0 updated (Run 2: `created: 0, updated: 0, unchanged: 243, programmesCreated: 0, programmesUpdated: 0, programmesUnchanged: 870`)
- [x] University counts unchanged on every screen (exact country & doctorate match; `universities-module8b.test.ts` 4/4 passed; `search_catalog_for_assistant` returns 0 training centres)
- [x] A student account cannot read the new table (`training-centers-module20a.test.ts`: disabled, student portal, and anon all returned `[]`)
- [x] Lint, typecheck, tests and build pass (see Section 3)
- [x] Report written in `docs/reports/module-20a.md`

## 5. Skills Used
- None required for UI (no UI screens added or modified in Module 20A).

## 6. Differences from SPEC & Decisions Taken
- In `training_centers_all_countries.json`, 34 ES/RO centres supplied `admission_requirements.entrance_exam_or_interview` as a boolean instead of a string; normalised `true` → `"yes"` and `false` → `"no"`.
- In the JSON, `ownership` used `"public-private"` (hyphen); normalised to `"public_private"` (underscore).
- `training_center_details` write policies mirror `universities_update_own_agency_admin` (admin-only for own agency or global rows; DELETE restricted to own agency).
- `src/features/universities/training-importer-persist.ts` uses a narrow local `UntypedDb` type because `npm run db:types` returned 403 on the current CLI token.

## 7. Problems, Known Limits, Open Questions
- **CLI `db:types` 403:** Regenerate `src/lib/supabase/database.types.ts` once logged in with a Supabase token that has Management API access to `qefnicuuhtnakbuiujuq`, then remove the `UntypedDb` shim in `training-importer-persist.ts`.
- **Two open questions** added to `docs/SPEC.md` A11 (vocational required documents per country; union rule for dual-track students).
- **Pre-existing** stray `zz-m20a-*` agencies are cleaned up in `afterAll` of `training-centers-module20a.test.ts` (note: pre-existing `zz_AgencyA/B` from earlier runs remain untouched).

## 8. Manual Steps for You
- When convenient, run `npx supabase login` with the account owning **GTS SOLUTION** and run `npm run db:types` to update `src/lib/supabase/database.types.ts`.

## 9. How to Test It Yourself
- Re-run dry run: `npx tsx scripts/import-training-centers.ts --dry-run` (should report `unchanged: 243, programmesUnchanged: 870, problems: []`).
- Run unit tests: `npx vitest run tests/unit/training-importer.test.ts`.
- Run RLS test: `npx vitest run tests/rls/training-centers-module20a.test.ts`.
- Open `/fr/universities` and `/fr/students/new`: counts, filters, and level dropdown remain unchanged with zero training centres or `formation_pro` visible.
