# Module 10B Report — Student Photo, Visual Dashboard, Statistics, and Command Palette Header

## 1. Summary

Completed all four approved changes of **Module 10B** across four sequential commits, updating `docs/SPEC.md` alongside each area without starting Module 13B or Module 14:

1. **Student photo (`8a46a39` — `feat: student photo`):** Added `students.photo_path` with `{student_id}/photo/{uuid}.webp` private Storage policies, client-side square crop/zoom/512px WebP compression via `react-easy-crop`, `"Use the ID photo"` preloading the `id_photo` image directly into the cropper, phone camera capture (`capture="user"`), batched `createSignedUrls` photo signing, shared `<StudentAvatar />` across student header/lists/search/dashboard/statistics/applications, activity logging, and Rule 22 exclusion in `src/lib/ai/sensitive-guard.ts`.
2. **Visual dashboard (`6a8b282` — `feat: visual dashboard`):** Added Recharts (`recharts`) + shadcn `src/components/ui/chart.tsx` and reusable chart primitives (`KpiCard`, `Sparkline`, `DonutChartCard`, `AreaChartCard`, `BarChartCard`, `FunnelChartCard`, `HeatmapChartCard`) plus `prefers-reduced-motion`-safe count-up/entry animations (`src/components/charts/motion.tsx`). Redesigned `/dashboard` for admin and employee roles with 4 KPI cards (trends + 5-month sparklines), clickable country/registrations/file-status/application-status charts, compact per-currency finance cards, and a single compact "Needs attention" count row linking to filtered `/students` lists.
3. **Statistics (`075a420` — `feat: statistics`):** Added `students.completed_at` and `applications.decided_at` lifecycle timestamps (maintained by triggers and backfilled from `activity_log`), SQL aggregation RPCs (`get_statistics_data` and `_stats_*` helpers), `/[locale]/statistics` with 6 URL-persisted tabs (`overview`, `applications`, `documents`, `finance`, `team`, `visa_scholarships`), period selector + `"Compare with previous period"`, Chart PNG download (`exportElementAsPng`), and admin-only formula-safe UTF-8 BOM CSV export (`/api/exports/statistics`).
4. **Cleaner header & command palette (Commit 4 — `feat: cleaner header, no home page`):** Replaced the temporary Home page with server-side redirect from `/` and `/{locale}` to `/{locale}/dashboard` (Option B), removed `"Accueil"` and `"Aperçu UI"` from sidebar navigation (keeping `/dev/preview` dev-only), replaced the 3 language buttons with a compact `Globe` + locale code popover preserving `"Français"`, `"English"`, and `"العربية"` options, and built a 420px pill / `/` / `Ctrl K` Command Palette (`CommandPalette`) with debounced student + university + page results, highlighted matches, keyboard navigation, recent queries/students, and a clean single-row `390px` mobile header.

## 2. Files Created, Changed, or Deleted, and Migrations Added

### Migrations Added
- `supabase/migrations/20261218130000_student_photo.sql`: Adds `students.photo_path`, updates Storage policies on `student-files` for `{student_id}/photo/{uuid}.webp` (active staff read, `can_edit_student(id)` write/delete), adds photo actions to `activity_log` allow-list, and updates `search_students` / dashboard payload.
- `supabase/migrations/20261218130100_fix_search_students_photo_path.sql`: Fixes `search_students` return projection for `photo_path`.
- `supabase/migrations/20261218140000_visual_dashboard_metrics.sql`: Extends `_dashboard_core_payload` with KPI month-over-month deltas, 5-month sparkline series, per-currency owed deltas, and separate `missing_only_count` / `rejected_docs_count`.
- `supabase/migrations/20261218150000_statistics_rpc_and_history.sql`: Adds `students.completed_at` and `applications.decided_at`, triggers (`sync_student_completed_at`, `sync_application_decided_at`), backfill from `activity_log`, 6 supporting indexes, and tab-scoped SQL RPCs (`_stats_overview`, `_stats_applications`, `_stats_documents`, `_stats_finance`, `_stats_team`, `_stats_visa_scholarships`, `get_statistics_data`).

### Commit 1 (`8a46a39` — `feat: student photo`)
- Created: `src/components/ui/avatar.tsx`, `src/lib/supabase/photo-urls.ts`, `src/features/students/photo-crop.ts`, `src/features/students/photo-actions.ts`, `src/features/students/components/student-photo-crop-dialog.tsx`, `src/features/students/components/student-photo-picker.tsx`, `src/features/students/components/use-student-photo.ts`, `src/features/applications/explorer-queries.ts`, `tests/unit/student-photo.test.ts`, `tests/rls/student-photo.test.ts`.
- Modified: `package.json`, `package-lock.json`, `docs/SPEC.md`, `messages/{fr,en,ar}.json`, `src/lib/ai/sensitive-guard.ts`, `src/lib/supabase/database.types.ts`, `src/features/activity/{constants.ts,format-activity.ts}`, `src/features/applications/{queries.ts,types.ts,components/explorer-integration.tsx}`, `src/features/dashboard/{queries.ts,types.ts,components/dashboard-attention-lists.tsx}`, `src/features/students/{queries.ts,search-actions.ts,search-queries-helpers.ts,types.ts}`, `src/features/students/components/{global-student-search.tsx,student-detail-sections.tsx,student-form-view.tsx,students-table-columns.tsx,use-student-form.ts}`, `src/app/[locale]/(app)/students/[id]/edit/page.tsx`, `tests/unit/ai-sensitive-guard.test.ts`.

### Commit 2 (`6a8b282` — `feat: visual dashboard`)
- Created: `src/components/ui/chart.tsx`, `src/components/charts/{area-chart.tsx,bar-chart.tsx,donut-chart.tsx,funnel-chart.tsx,heatmap-chart.tsx,kpi-card.tsx,math.ts,motion.tsx,sparkline.tsx,index.ts}`, `src/features/dashboard/components/dashboard-attention-card.tsx`.
- Modified: `docs/SPEC.md`, `messages/{fr,en,ar}.json`, `src/app/globals.css`, `src/features/dashboard/{queries.ts,types.ts}`, `src/features/dashboard/components/{admin-dashboard-view.tsx,dashboard-charts.tsx,dashboard-finance-section.tsx,dashboard-kpi-strip.tsx,dashboard-skeleton.tsx,employee-dashboard-view.tsx}`, `tests/unit/dashboard-and-csv.test.ts`, `tests/e2e/dashboard-and-exports.spec.ts`.
- Deleted: `src/features/dashboard/components/dashboard-attention-lists.tsx`, `src/features/dashboard/components/dashboard-applications-section.tsx`.

### Commit 3 (`075a420` — `feat: statistics`)
- Created: `src/lib/charts/export-chart.ts`, `src/app/[locale]/(app)/statistics/page.tsx`, `src/app/api/exports/statistics/route.ts`, `src/features/statistics/{index.ts,types.ts,period.ts,mappers.ts,queries.ts,export-csv.ts}`, `src/features/statistics/components/{chart-download-action.tsx,statistics-filters-bar.tsx,statistics-skeleton.tsx,statistics-view.tsx,tab-applications.tsx,tab-documents.tsx,tab-finance.tsx,tab-overview.tsx,tab-team.tsx,tab-visa-scholarships.tsx}`, `tests/unit/statistics-helpers.test.ts`, `tests/rls/statistics-module10b.test.ts`.
- Modified: `docs/SPEC.md`, `messages/{fr,en,ar}.json`, `src/lib/supabase/database.types.ts`, `src/app/[locale]/(app)/layout.tsx`, `src/components/layout/sidebar-nav-list.tsx`.

### Commit 4 (`feat: cleaner header, no home page`)
- Created: `src/features/students/components/{command-palette-helpers.tsx,command-palette-rows.tsx,command-palette.tsx}`, `tests/e2e/module-10b.spec.ts`, `docs/reports/module-10b.md`.
- Modified: `docs/SPEC.md`, `messages/{fr,en,ar}.json`, `src/app/globals.css`, `src/app/[locale]/(app)/{layout.tsx,page.tsx}`, `src/components/layout/{app-shell.tsx,language-switcher.tsx,sidebar-nav-list.tsx}`, `src/features/auth/actions.ts`, `src/features/dashboard/components/dashboard-charts.tsx`, `src/features/statistics/components/tab-visa-scholarships.tsx`, `src/features/students/{search-actions.ts,components/global-student-search.tsx}`, `vitest.config.mts`, `tests/rls/rls-test-helpers.ts`, and all 11 existing `tests/e2e/*.spec.ts` specs (updated post-login `/fr/dashboard` / `/en/dashboard` routing & dashboard parity assertions).

*(No TypeScript/TSX file under `src/` excluding generated `src/lib/supabase/database.types.ts` exceeds 250 lines: `filesOver250: []`.)*

## 3. Commands Run

- `npx supabase db push --remote --yes` & `npm run db:types`: Applied all 4 Module 10B migrations cleanly to `qefnicuuhtnakbuiujuq` and regenerated `src/lib/supabase/database.types.ts`.
- `npm run lint`: Passed (`eslint --max-warnings 0`, `0` errors, `0` warnings).
- `npm run typecheck`: Passed (`next typegen && tsc --noEmit`, `0` errors).
- `npm run test`: Passed (`36` files, `104/104` unit + RLS tests passed in `152.09s`; run after final `src/` & `messages/` edits).
- `npm run build`: Passed (`next build`, `84/84` routes compiled/generated cleanly; run after final `src/` & `messages/` edits).
- `npm run test:e2e`: Passed sequentially in one run (`12/12` specs passed in `5.8m`, `workers: 1`, `0` skips; run after final E2E test edit).
- Statistics performance check (Commit 3, with `npx tsx scripts/fake-data.ts --count 500`, `544` total students in DB, then `--clean-perf` removing all `500` tagged perf rows):
  - `overview`: `312 ms`
  - `applications`: `208 ms`
  - `documents`: `287 ms`
  - `finance`: `201 ms`
  - `team`: `508 ms`
  - `visa_scholarships`: `150 ms`
- Hygiene & bundle checks after final run:
  - `.next/static` scan for secret key names and `.env.local` values: `staticSecretLeaks: 0`.
  - Line-count scan across `src/**/*.{ts,tsx}` (excluding `database.types.ts`): `filesOver250: []`.
  - `npx tsx scripts/cleanup-test-accounts.ts --confirm`: deleted `3` leftover test accounts (`2` admin, `1` emp) leaving only the `5` permanent demo employees; `rlsUsers: 0`; `44` students (`4` seeded + `40` demo) remain.

## 4. "Done When" Checklist

| Criterion | Status | Evidence |
|---|---|---|
| Every student shows photo or initials everywhere listed | Done | `<StudentAvatar />` in student header, `/students`, `/students/registrations`, global Command Palette, dashboard/statistics finance & explorer lists, batched via `signStudentPhotoUrls`; E2E `module-10b.spec.ts` |
| Dashboard has no paragraph text; every number/chart part opens matching list | Done | `AdminDashboardView`, `EmployeeDashboardView`, `DashboardKpiStrip`, `DashboardVisualCharts`, `DashboardAttentionCard`; E2E parity check in `dashboard-and-exports.spec.ts` + donut click in `module-10b.spec.ts` |
| Statistics shows 6 tabs with period comparison and matching click-throughs | Done | `/[locale]/statistics` with `overview`, `applications`, `documents`, `finance`, `team` (admin-only), `visa_scholarships`; SQL RPCs verified `< 1s` at `544` students; RLS tested in `statistics-module10b.test.ts`; E2E period + compare + funnel click in `module-10b.spec.ts` |
| No Home page or preview entry in sidebar | Done | `/[locale]/page.tsx` redirects to `/[locale]/dashboard`; sidebar omits `"Accueil"` & `"Aperçu UI"`; `/dev/preview` stays dev-only; E2E verified in `module-10b.spec.ts` |
| Command palette works with mouse and keyboard on desktop & phone | Done | Pill + `/` + `Ctrl K` + Arrow/Enter/Esc + Arabic name/phone/masked passport/university/page navigation + `390px` zero overflow verified in `module-10b.spec.ts` & `students-search-filters.spec.ts` |
| Animations respect `prefers-reduced-motion` | Done | `useReducedMotion()` in `src/components/charts/motion.tsx` and `@media (prefers-reduced-motion: reduce)` in `src/app/globals.css` |
| `lint` (0 warnings), `typecheck`, `test`, `build`, `test:e2e` pass sequentially; no file > 300 lines | Done | All 5 checks passed (`eslint --max-warnings 0`, `36` test files / `104` tests, `next build`, `12/12` Playwright E2E specs), `0` files > 250 lines |

## 5. Skills Used

- `ui-ux-pro-max` (`python .agents/skills/ui-ux-pro-max/scripts/search.py ... --domain chart`, `--domain ux`, `--domain style`): Guided Recharts chart selection, accessible tabular/caption semantics, zero-sentence dashboard hierarchy, command palette ergonomics, and animation reduced-motion behavior.

## 6. Differences from SPEC and Decisions Taken Alone

- **Approved routing Option B:** Root `/` and `/{locale}` redirect to `/{locale}/dashboard`; sidebar/mobile brand logos link to `/dashboard`; `loginAction` and `changePasswordAction` redirect to `/dashboard`.
- **Approved `"Use the ID photo"` UX:** Opens the square cropper dialog preloaded with the `id_photo` file image so staff center/zoom and click Save cleanly before uploading the 512 px WebP crop.
- **Approved `completed_at` / `decided_at` backfill counts:** Migration `20261218150000` backfilled timestamps from `activity_log` first, falling back to `updated_at` only where no transition history existed (`completed_students = 1`: `0` from history, `1` fallback to `updated_at`; `decided_apps = 10`: `10` from history, `0` fallback).
- **Vitest timeout configuration (`vitest.config.mts`):** Increased default test and hook timeouts from `5s`/`10s` to `30s` with `fileParallelism: false` so live cloud Supabase RLS suites do not time out under network RTT variance, and guarded `teardownRlsContext` against undefined context.
- **Fixed `students.filters.fileStatusValues` keys & palette query echo:** Fixed pre-commit `MISSING_MESSAGE` errors in `dashboard-charts.tsx` and `tab-visa-scholarships.tsx` (`filters.statusValues.*` -> `filters.fileStatusValues.*`), and kept `shell.palette.viewAllStudents` generic (`"Voir tous les étudiants correspondants"` / `"See all matching students"`) so searching by passport number never echoes raw passport digits back into the DOM.

## 7. Problems, Known Limits, and Open Questions

- Recharts triggers client-side width/height responsive container sizing, so PNG export (`exportElementAsPng`) renders SVG elements in the client browser and is gated to interactive desktop/mobile viewports cleanly; SSR never executes chart canvas rendering.
- All performance timings (`150–508 ms`) and E2E runs (`12/12`) were measured against the remote cloud Supabase project (`qefnicuuhtnakbuiujuq`), so wall-clock timings depend on network latency to Supabase.

## 8. Manual Steps Required

- None. All database migrations (`20261218130000`, `20261218130100`, `20261218140000`, `20261218150000`), generated types, dependencies (`react-easy-crop`, `recharts`), and i18n keys (`fr`/`en`/`ar`) are already applied and verified.

## 9. How to Test It Yourself

1. Start the app (`npm run dev`), open `/fr` or `/` while signed in — confirm it lands directly on `/fr/dashboard` with 4 KPI cards, charts, per-currency finance cards, and compact attention counts.
2. Open a student, click their avatar (`Choisir une photo` or `Utiliser la photo d'identité` when `id_photo` has an image), crop/zoom and save, then confirm the photo appears in `/students`, `/students/registrations`, `/dashboard`, and the Command Palette.
3. Press `/` or `Ctrl+K`, search by Arabic name, phone digits, university name, or page (`Statistiques`), navigate with `ArrowUp`/`ArrowDown` + `Enter`, and switch language via the compact top-bar globe menu on a `390px` phone viewport.
4. Open `/fr/statistics`, switch tabs (`Applications`, `Documents`, `Finances`, `Équipe`, `Visa et bourses`), toggle `"Comparer avec la période précédente"`, download PNG / CSV (admin), and verify every chart link opens the matching `/students` list.
