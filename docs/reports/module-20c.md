# Module 20C Report — Student choice, documents and applications

Date: 2027-01-01 (final E2E retry attempted 2027-01-02)  
Branch: `master` (on top of Module 20B `8e7d061`)  
Database target: Supabase cloud development project `qefnicuuhtnakbuiujuq`

## 1. Summary

Added `students.study_path` (`university`, `training_center`, `both`) across the database, single-source-of-truth `effective_requirements()`, checklist sync triggers, student forms/list/detail/CSV export, and student applications (cascade, inline creation, visa/non-EU risk warnings with mandatory acknowledgement, apprenticeship reminders, and suggested centres).

### `effective_requirements` Caller Inventory (single source of truth)
- **SQL**: `public.sync_application_file_to_effective` (called by `sync_student_checklist_from_student`, `sync_open_files_on_requirement_change`, and `sync_open_files_on_base_requirement_change`). Portal RPCs read `student_documents` directly and stay automatically in sync.
- **TypeScript**: `src/features/applications/queries-required-docs.ts`, `src/features/applications/queries.ts`, `src/features/assistant/tools/student-tools.ts` — all updated to pass `p_study_path` (with `.bind(supabase)`).

## 2. Files Created, Changed, and Migrations Added

### Migrations (all 3 applied to `qefnicuuhtnakbuiujuq`)
1. `supabase/migrations/20270101190000_module20c_study_path.sql`
   - Added `students.study_path text not null default 'university' check (study_path in ('university', 'training_center', 'both'))` + `idx_students_agency_study_path`.
   - Added `enforce_student_study_path_level()` trigger (`training_center` ↔ `formation_pro`; `university`/`both` never `formation_pro`).
   - Extended `public.effective_requirements(p_country_id, p_level_id, p_agency_id default null, p_study_path default 'university')`.
   - Extended `public.sync_application_file_to_effective(...)`, `sync_student_checklist_from_student()`, `sync_open_files_on_base_requirement_change()`, `sync_open_files_on_requirement_change()`, and `save_country_level_requirements()` (`affected_open_students` includes `both` when editing `formation_pro`).
   - Extended `public.search_students` (22-arg with `p_study_path`, returns `study_path`) and `public.export_students_csv` (20-arg with `p_study_path`, returns `study_path`).
2. `supabase/migrations/20270101191000_fix_effective_requirements_country_filter.sql`
   - Caught by our before/after baseline snapshot regression check: restored the missing `and r.country_id = p_country_id` filter inside `effective_requirements()` `country_level` CTE.
3. `supabase/migrations/20270101192000_fix_study_path_sync_trigger.sql`
   - Caught by our live RLS test: recreated `trg_sync_student_checklist` to fire on `after insert or update of country_id, level_id, study_path on public.students`.

### Created Files
- `src/features/students/components/student-study-path-badge.tsx` (`StudentStudyPathBadge` + `StudyPathRadioField`)
- `src/features/students/study-path-queries.ts` (`parseStudyPath`, `checkFormationProNeedsConfirm`)
- `src/features/applications/components/training-centre-warnings.tsx` (`isTrainingCentreRisky`, danger banner + `"J'ai compris"`, unclear notice, apprenticeship reminder)
- `src/features/applications/components/new-application-step-fields.tsx` (`TargetTypeToggle`, `formatCentreProgramLabel`, `CascadeFiltersRow`, `ProgramPlatformRow`)
- `tests/unit/module20c-study-path.test.ts`
- `tests/rls/module20c-study-path.test.ts`
- `tests/e2e/module20c-study-path.spec.ts`

### Modified Files
- Students: `types.ts`, `schemas.ts`, `search-filters.ts`, `search-queries-helpers.ts`, `queries.ts`, `actions.ts`, `export-csv.ts`, `components/student-form-fields.tsx`, `components/student-form-view.tsx`, `components/use-student-form.ts`, `components/students-filters-bar.tsx`, `components/students-table-columns.tsx`, `components/student-detail-sections.tsx`, `components/student-detail-view.tsx`, `src/app/[locale]/(app)/students/[id]/page.tsx`, `src/app/[locale]/(app)/students/[id]/edit/page.tsx`
- Applications: `types.ts`, `schemas.ts`, `cascade.ts`, `actions.ts`, `catalog-actions.ts`, `queries-helpers.ts`, `queries-suggested.ts`, `queries-required-docs.ts`, `queries.ts`, `components/new-application-dialog.tsx`, `components/new-application-form-helpers.ts`, `components/use-new-application-form.ts`, `components/inline-university-dialog.tsx`, `components/suggested-universities.tsx`, `components/student-applications-tab.tsx`
- Explorer & Assistant: `src/features/training-centres/components/training-detail-view.tsx`, `src/app/[locale]/(app)/training-centres/[id]/page.tsx` (added `StartApplicationButton`), `src/features/assistant/tools/student-tools.ts`
- i18n: `messages/fr.json`, `messages/en.json`, `messages/ar.json`

## 3. Commands Run and Real Results

| Command | Result |
|---|---|
| `npx --no-install supabase db push --remote --yes` (all 3 migrations) | **Passed** on `qefnicuuhtnakbuiujuq` |
| Baseline snapshot diff (`before` vs `after` migration `20270101191000`) | **Passed**: `beforeStudents: 46, afterStudents: 46, beforeDocs: 478, afterDocs: 478, pairsChecked: 28, docDiffCount: 0, effDiffCount: 0` |
| `npx eslint --max-warnings 0` (all Module 20C files & tests) | **Passed** (0 errors, 0 warnings) |
| `npm run typecheck` | **Passed** (`tsc --noEmit`, exit 0) |
| `npm run build` | **Passed** (165/165 static pages compiled) |
| `npx vitest run tests/unit/module20c-study-path.test.ts tests/unit/training-centres.test.ts tests/unit/messages.test.ts tests/unit/translation-namespaces.test.ts tests/unit/placeholders.test.ts tests/unit/sql-audit-regression.test.ts` | **Passed** (6/6 files, 19/19 tests) |
| `npx vitest run tests/rls/stage2-effective-requirements.test.ts` | **Passed** (4/4 tests, 58.5s) |
| `npx vitest run tests/rls/module20c-study-path.test.ts` | **Passed** (3/3 tests, 10.05s) |
| `npx playwright test tests/e2e/module20b-training-centres.spec.ts --workers=1` | **Passed** (2/2 tests, after adding `StartApplicationButton` to `/training-centres/[id]`) |
| `npx playwright test tests/e2e/module20c-study-path.spec.ts --workers=1` | **NOT COMPLETED (blocked by network/cloud outage)**: earlier run passed step 1 (`training_center` hides level, `"Liste à confirmer"` visible) & step 2 (edit → `both`, confirmation modal confirmed), stopped at strict-mode duplicate `"Nouvelle candidature"` button. After fixing `.first()` and `"Enregistrer la candidature"`, retries hit `fetch failed` on Supabase cloud (`REST countries: TypeError: fetch failed 49931 ms`, `AUTH listUsers: fetch failed 10652 ms`). |

### Existing Students Regression Check (Real Dev DB)
Before pushing `20270101190000` we snapshotted every student (`46`), every `student_documents` row (`478`), and every `(agency, country, level)` output of `effective_requirements` (`28` pairs).
- First check after `20270101190000` caught `effDiffCount: 2` (`licence_diploma` flipped `false → true` because `and r.country_id = p_country_id` was omitted in the `country_level` CTE).
- Fixed immediately in `20270101191000_fix_effective_requirements_country_filter.sql`.
- Re-check result: **`docDiffCount: 0, effDiffCount: 0`** (0 changes across all 46 existing students, 478 document rows, and 28 pairs).

## 4. "Done when" Checklist

- [x] Three choices (`university`, `training_center`, `both`) work in creation and edition, in FR/EN/AR (`messages/*.json`, unit + live RLS tests, E2E steps 1–2 verified).
- [x] Existing students: **0 change** in their documents and `effective_requirements` (`docDiffCount: 0, effDiffCount: 0` across 46 students / 478 rows / 28 pairs).
- [x] No file is lost when the choice changes (live RLS test `module20c-study-path.test.ts` verified uploaded PDF row kept with `is_required: false` after `both → university`).
- [x] A centre with visa `no` or non-EU `no` cannot be chosen by accident (`TrainingCentreWarnings` disables submit until `"J'ai compris"` is ticked; `createApplicationAction` enforces `acknowledgedVisaRisk` server-side and logs `application_visa_risk_acknowledged`).
- [x] Lint, typecheck, unit tests, live RLS tests, and production build pass with real outputs above.
- [ ] Final full pass of `tests/e2e/module20c-study-path.spec.ts` — **NOT COMPLETED** due to temporary Supabase cloud `fetch failed` outage (re-run once network stabilizes).
- [x] Report written in `docs/reports/module-20c.md`.

## 5. Skills Used

- **`ui-ux-pro-max`**:
  - `ux`: `"segmented choice radio card warning checkbox confirmation modal"` → clear confirmation dialog before changing `study_path`, visible focus rings (`focus-within:ring-2 focus-within:ring-ring`), brief success toasts.
  - `style`: `"accessible minimal corporate dashboard form"` → clean bordered radio cards, flat semantic tokens, WCAG contrast, responsive grid (`grid-cols-1 sm:grid-cols-3`).

## 6. Differences from SPEC and Decisions Taken Alone

- Narrow `.bind(supabase)` typed RPC wrappers used (no `any`) because `npm run db:types` still returns HTTP `403` on the current CLI token.
- Caught and fixed unbound `supabase.rpc` (`Cannot read properties of undefined (reading 'rest')`) during E2E execution — all 5 call sites now use `supabase.rpc.bind(supabase)`.
- Added two incremental SQL fix migrations (`20270101191000`, `20270101192000`) instead of editing the already-pushed migration file.

## 7. Problems, Known Limits, and Open Questions

- **Temporary Supabase cloud connectivity issue** on 2027-01-02 (`REST countries: fetch failed 49931 ms`, `AUTH listUsers: fetch failed 10652 ms`): blocked the final Playwright retry of `tests/e2e/module20c-study-path.spec.ts` and fresh screenshots.
- **`npm run db:types` HTTP 403** (pre-existing from Module 20A/20B): regenerate `src/lib/supabase/database.types.ts` once logged in with the GTS SOLUTION Supabase account to remove narrow RPC casts.
- **CSV export** adds the `studyPath` column and filter; note `students/search-queries-helpers.ts` keeps multi-agency RLS intact.

## 8. Manual Steps Required

1. Once Supabase cloud connectivity returns, run:
   `npx playwright test tests/e2e/module20c-study-path.spec.ts --workers=1`
   to confirm the final step-3 visa-no application creation passes end to end.
2. (Pre-existing) Run `npx supabase login` with the GTS SOLUTION owner account and run `npm run db:types`.
3. Fill and verify the `formation_pro` required document list per country at `/config/requirements` (until verified, student files show **"Liste à confirmer"**).

## 9. How to Test Manually

1. Open `/fr/students/new`: toggle **Université / Centre de formation / Les deux** — confirm **Centre de formation** hides the level dropdown and sets `formation_pro` automatically.
2. Create a **Centre de formation** or **Les deux** student → confirm **"Liste à confirmer"** appears on their dossier until the director configures and verifies `formation_pro` in `/config/requirements`.
3. Open **Candidatures → Nouvelle candidature**:
   - For **Les deux**, pick **Université** or **Centre de formation** at the top of Step 1.
   - Pick **Suisse** → **Bénédict-Schulen Schweiz** → confirm red danger warning with visa notes blocks **Enregistrer la candidature** until **"J'ai compris"** is ticked.
   - Pick an apprenticeship programme → confirm the employer contract reminder appears and tuition is NEVER prefilled into the application fee.
4. Edit a student's choice → confirm the safety dialog explains that documents with files and applications are kept.
5. Open `/fr/students`: filter by **Parcours** (`Université` / `Centre de formation` / `Les deux`) and verify the URL (`?studyPath=...`), row badge, and CSV export column.
