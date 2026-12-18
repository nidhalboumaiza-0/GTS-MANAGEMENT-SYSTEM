# Module 9 Report: Search, Filters, and Monthly Groups

## 1. Summary
Implemented Module 9 (rule 10) on top of Module 7's `/students` workspace without duplicating pages:
- Country-filtered views (`/students?country=<code>`) and full shareable URL filters (`tab`, `country`, `year`, `month`, `level`, `status`, `assignedTo`, `university`, `field`, `appStatus`, `owed`, `hasVisa`, `visaStatus`, `hasScholarship`, `q`, `page`) with removable chips and a single "Clear all" reset.
- Database-side normalization (`normalize_search_text` with `unaccent`, lowercase, and Arabic alef/ta-marbuta/alif-maqsura/tashkeel/tatweel normalization, plus `extract_phone_digits`) powering a generated `students.search_text` column, `pg_trgm` GIN indexes, and the `SECURITY INVOKER` `search_students(...)` RPC.
- Monthly grouping by `registered_on` (`Africa/Tunis`), newest month first, showing the exact per-month matching count alongside server-side pagination (`PAGE_SIZE = 25`).
- Top-bar `<GlobalStudentSearch />` with `/` keyboard shortcut, keyboard navigation, cross-country/cross-month live results, and masked passport display (`••••XX`) in both top-bar hits and table rows even when matched by passport number.

## 2. Files Created, Changed, or Deleted, and Migrations Added
### Migrations Added
- `supabase/migrations/20261218070000_module9_search_filters.sql`: fixed `normalize_search_text` regex escaping, recreated `students.search_text` as a generated column, added `pg_trgm` GIN and btree composite indexes, and created `public.search_students(...)`.
- `supabase/migrations/20261218070100_restore_normalize_phone_digits.sql`: restored Module 7's Tunisian prefix stripping inside `public.normalize_phone_digits` (for duplicate detection) and added `public.extract_phone_digits` for Module 9 substring digit search and GIN indexing.

### Files Created
- `src/features/students/search-normalize.ts`
- `src/features/students/search-filters.ts`
- `src/features/students/search-actions.ts`
- `src/features/students/search-queries-helpers.ts`
- `src/features/students/components/global-student-search.tsx`
- `src/features/students/components/students-filters-bar.tsx`
- `src/features/students/components/students-advanced-filters.tsx`
- `src/features/students/components/students-filter-chips.tsx`
- `src/features/students/components/students-monthly-groups.tsx`
- `tests/unit/students-search.test.ts`
- `tests/rls/students-search-module9.test.ts`
- `tests/e2e/students-search-filters.spec.ts`
- `docs/reports/module-09.md`

### Files Changed
- `src/app/[locale]/(app)/layout.tsx` (wired `<GlobalStudentSearch />` into `AppShell`)
- `src/app/[locale]/(app)/students/page.tsx` (parsed full URL filter state)
- `src/components/layout/app-shell.tsx` (single responsive search container in `AppHeader`)
- `src/features/students/index.ts`, `src/features/students/types.ts`, `src/features/students/queries.ts`, `src/features/students/README.md`
- `src/features/students/components/students-list-view.tsx`, `src/features/students/components/students-table-columns.tsx`
- `src/lib/supabase/database.types.ts` (regenerated from remote schema)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json`

## 3. Commands Run
- `npx supabase db push --remote --yes`: pushed both `20261218070000_module9_search_filters.sql` and `20261218070100_restore_normalize_phone_digits.sql` cleanly.
- `npm run db:types`: regenerated `src/lib/supabase/database.types.ts` cleanly.
- `npm run lint`: passed (0 errors, 0 warnings).
- `npm run typecheck`: passed (`next typegen && tsc --noEmit`).
- `npm run test`: passed (`22` test files, `64/64` tests passed across unit and RLS suites).
- `npm run build`: passed (`next build` succeeded, `69/69` static/route outputs).
- `npx playwright test tests/e2e/students-search-filters.spec.ts`: passed (`1 passed (18.8s)`).
- `npm run test:e2e` (default 4 workers): `8 passed`, `1 failed` (`applications-and-fees.spec.ts` 5s toast timeout under concurrent cloud DB contention; subsequent retry with `--workers=2` hit remote latency timeouts on 4 specs while passing `students-search-filters.spec.ts`).
- `npx playwright test --workers=1`: passed (`9 passed (3.2m)` across all 9 E2E spec files).
- Line-count check across `src/` and `tests/` (excluding generated `database.types.ts`): all files `<= 250` lines.

## 4. "Done When" Checklist
- **Country pages listing that country's students:** Done — `/students?country=<code>` resolves and locks country filter chip + sidebar links + header flag (`getStudentsList` + `StudentsHeaderBar`).
- **Combined URL-persisted filters + removable chips + "Clear all":** Done — verified in `tests/unit/students-search.test.ts` and `tests/e2e/students-search-filters.spec.ts` ("Switzerland + January 2027 + Master" survives `page.reload()` and resets via "Tout effacer").
- **Group results by registration month (`registered_on`, `Africa/Tunis`), newest first, count per month:** Done — `search_students` computes `month_counts` and orders `registered_on desc`, rendered by `StudentsMonthlyGroups`.
- **Global search in top bar (`/`) across all countries/months, Arabic + `unaccent` + digits-only phone + masked passport:** Done — verified by `tests/unit/students-search.test.ts`, `tests/rls/students-search-module9.test.ts`, and `tests/e2e/students-search-filters.spec.ts` (`"sei"`, `"سيف"`, `"seïf"`, partial phone digits, and passport number returning masked `••••XX`).
- **Pagination for 2,000+ students + DB-side `search_text` + `pg_trgm` GIN index:** Done — generated column `students.search_text`, `idx_students_search_trgm`, `idx_students_phone_digits_trgm`, and `p_page`/`p_page_size` server pagination (`25` per page).
- **RLS disabled staff sees nothing:** Done — verified in `tests/rls/students-search-module9.test.ts`.
- **Lint (0 warnings), typecheck, test, build, E2E pass; no file over 300 lines:** Done.

## 5. Skills Used
- `.agents/skills/ui-ux-pro-max/SKILL.md` (`python .agents/skills/ui-ux-pro-max/scripts/search.py` for `"search filter chips keyboard shortcut pagination"` and `"search filters timeline grouped list"`): applied `flex-wrap` filter chips, accessible `<button>` / combobox `aria-controls` semantics, `"/"` keyboard shortcut ignoring editable fields, debounced autocomplete dropdown, and helpful empty state with reset CTA.

## 6. Differences from SPEC and Decisions Taken
- Rendered a single responsive `{resolvedSearch}` slot inside `AppHeader` (via flex `order-last w-full lg:order-none lg:flex-1`) instead of two hidden/visible duplicates so `aria-controls` IDs, `/` focus targeting, and screen readers interact with one combobox node.
- Split phone normalization into `normalize_phone_digits` (Module 7 exact Tunisian `+216`/`00216` normalization for duplicate detection) and `extract_phone_digits` (raw digits for partial substring phone matching in `search_students`).

## 7. Problems, Known Limits, and Open Questions
- Running all 9 Playwright specs concurrently against the remote cloud Supabase project (`--workers=4` or `--workers=2`) can trigger transient `5000ms` Server Action/toast timeouts, particularly in heavy upload specs (`documents-checklist.spec.ts`, `applications-and-fees.spec.ts`); running sequentially (`--workers=1`) passes all 9 specs reliably.

## 8. Manual Steps Required
- None (`20261218070000_module9_search_filters.sql` and `20261218070100_restore_normalize_phone_digits.sql` are already pushed to `qefnicuuhtnakbuiujuq`).

## 9. How to Test Yourself
1. Log in and press `/` from anywhere outside an input field to focus the top-bar search box; search `"sei"`, `"سيف"`, `"seïf"`, a phone digit fragment, or a student's passport number and verify masked passport output (`••••XX`).
2. Open **Students** (or any country destination in the sidebar), combine filters (e.g., Country = Switzerland, Year = 2027, Month = January, Level = Master), verify monthly groups and counts, reload the page to confirm URL persistence, remove individual chips or click **Clear all**.
