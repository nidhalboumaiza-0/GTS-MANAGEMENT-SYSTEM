# Module 10 Report: Dashboard and Exports

## 1. Summary
Implemented Module 10 (**dashboard, activity log enhancements, and admin CSV exports**):
- Added role-aware `/dashboard` backed by `SECURITY INVOKER` SQL aggregation RPCs (`get_admin_dashboard_data` and `get_employee_dashboard_data`), with KPI totals, `ChartWrapper` token visualizations (country with flags, level, last 12 months, employee), 4 "needs attention" lists (missing/rejected docs oldest first, expiring passports within 6 months, unready visa files, overdue fees > 30 days), applications/fields/scholarships metrics, and per-currency agency fee & owed totals (minor units, 3 decimals for TND, never mixing currencies).
- Made every dashboard count and chart bar clickable to `/students` with matching Module 9 URL filters (extending `search_students` with `scholarship`, `missingDocs`, `passportExpiring`, and `owedDays` so dashboard numbers match the filtered student list 1-to-1).
- Reused Module 5's `ActivityHistoryPanel` across `/activity`, `/staff/[id]?tab=history`, and `/students/[id]?tab=history`, adding an employee filter on global/student views and admin-only CSV export.
- Implemented UTF-8 BOM + formula-injection-safe CSV exports (`/api/exports/students` and `/api/exports/activity`), admin-only, with masked passports (`••••XX`), zero sensitive document contents (rule 22), and automatic `activity_log` export auditing (`log_activity('export', ...)`).

## 2. Files Created, Changed, or Deleted, and Migrations Added
### Migrations Added
- `supabase/migrations/20261218080000_module10_dashboard_exports.sql`

### Files Created
- `src/lib/csv.ts`
- `src/features/students/export-csv.ts`
- `src/features/activity/export-csv.ts`
- `src/features/activity/components/use-activity-filters.ts`
- `src/features/dashboard/types.ts`
- `src/features/dashboard/queries.ts`
- `src/features/dashboard/index.ts`
- `src/features/dashboard/components/admin-dashboard-view.tsx`
- `src/features/dashboard/components/employee-dashboard-view.tsx`
- `src/features/dashboard/components/dashboard-kpi-strip.tsx`
- `src/features/dashboard/components/dashboard-charts.tsx`
- `src/features/dashboard/components/dashboard-attention-lists.tsx`
- `src/features/dashboard/components/dashboard-applications-section.tsx`
- `src/features/dashboard/components/dashboard-finance-section.tsx`
- `src/features/dashboard/components/dashboard-skeleton.tsx`
- `src/app/[locale]/(app)/dashboard/page.tsx`
- `src/app/[locale]/(app)/dashboard/loading.tsx`
- `src/app/[locale]/(app)/activity/page.tsx`
- `src/app/[locale]/(app)/activity/loading.tsx`
- `src/app/api/exports/students/route.ts`
- `src/app/api/exports/activity/route.ts`
- `tests/unit/dashboard-and-csv.test.ts`
- `tests/rls/dashboard-and-exports.test.ts`
- `tests/e2e/dashboard-and-exports.spec.ts`
- `docs/reports/module-10.md`

### Files Changed
- `src/app/[locale]/(app)/layout.tsx` (enabled `/dashboard` sidebar item for both admins and employees)
- `src/app/[locale]/(app)/students/[id]/page.tsx` (reads `actorId` filter param)
- `src/features/dashboard/README.md`, `src/features/activity/README.md`
- `src/features/activity/types.ts`, `src/features/activity/constants.ts`, `src/features/activity/queries.ts`, `src/features/activity/components/activity-filters-bar.tsx`, `src/features/activity/components/activity-history-panel.tsx`
- `src/features/staff/components/staff-detail-view.tsx` (passes `fixedActorId` for scoped activity CSV export)
- `src/features/students/index.ts`, `src/features/students/types.ts`, `src/features/students/search-filters.ts`, `src/features/students/search-queries-helpers.ts`, `src/features/students/components/students-filter-chips.tsx`, `src/features/students/components/students-list-view.tsx`, `src/features/students/components/student-detail-view.tsx`
- `src/lib/supabase/database.types.ts` (regenerated from remote schema)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (added Module 10 keys + fixed pre-existing missing `activity.messages.document_file_reused` and `document_year_added`)

## 3. Commands Run
- `npx supabase db push --remote --yes`: pushed `20261218080000_module10_dashboard_exports.sql` cleanly.
- `npm run db:types`: regenerated `src/lib/supabase/database.types.ts`.
- `npm run lint`: passed (`0` errors, `0` warnings).
- `npm run typecheck`: passed (`next typegen && tsc --noEmit`).
- `npm run test`: passed (`24` files, `70/70` tests passed across unit and RLS suites).
- `npm run build`: passed (`next build`, `77` static/route outputs).
- `npm run test:e2e`: passed (`10` specs passed sequentially in `3.2m`).
- Line-count check across `src/` and `tests/` (excluding generated `database.types.ts`): all files `<= 250` lines.

## 4. "Done When" Checklist
- **Dashboard numbers match `/students` for the same filters:** Done — SQL predicate `_match_filtered_student(...)` backs both `search_students` and `export_students_csv`, and clickable dashboard totals/charts/attention counts open `/students` with exact matching URL filters (`dashboard-and-exports.test.ts` and `dashboard-and-exports.spec.ts`).
- **Admin vs Employee dashboards & RLS:** Done — `get_admin_dashboard_data` and `export_students_csv` enforce `is_admin()`; `get_employee_dashboard_data` restricts to `assigned_to = auth.uid()` and blocks disabled staff (`dashboard-and-exports.test.ts`).
- **CSV exports admin-only, BOM + formula-injection safe, Arabic intact, passport masked, no sensitive docs, logged:** Done — verified by `tests/unit/dashboard-and-csv.test.ts`, `tests/rls/dashboard-and-exports.test.ts`, and `tests/e2e/dashboard-and-exports.spec.ts`.
- **Lint (0 warnings), typecheck, test, build, test:e2e (10/10), no file > 300 lines:** Done.

## 5. Skills Used
- `.agents/skills/ui-ux-pro-max/SKILL.md` (`analytics dashboard admin --design-system`, `bar chart comparison --domain chart`, `loading skeleton --domain ux`): applied clickable `ChartWrapper` bars using semantic chart tokens (`chart-1`..`chart-5`), semantic status badges/icons, RTL-flipped progress bars (`rtl:-scale-x-100`), and non-jumping `DashboardSkeleton` / `ActivityLoading` skeletons.

## 6. Differences from SPEC and Decisions Taken
- Added `scholarship`, `missingDocs`, `passportExpiring`, and `owedDays` URL filters to `search_students` and `StudentsFilterChips` so even specialized dashboard counts ("Missing/rejected documents", "Passports expiring within 6 months", "Fees owed > 30 days", "Files per scholarship") link to matching `/students` results 1-to-1.
- Added `/activity` as a dedicated admin audit page alongside `/staff/[id]?tab=history` and `/students/[id]?tab=history`, all sharing `ActivityHistoryPanel` and `/api/exports/activity`.

## 7. Problems, Known Limits, and Open Questions
- Fixed two pre-existing missing translation keys (`activity.messages.document_file_reused` and `activity.messages.document_year_added`) discovered when exporting historical `activity_log` rows generated by Module 8D tests.
- Left unrelated working-tree edit in `.gitignore` (`/tmp/`) untouched and uncommitted.

## 8. Manual Steps Required
- None (`20261218080000_module10_dashboard_exports.sql` is already pushed to `qefnicuuhtnakbuiujuq`).

## 9. How to Test Yourself
1. Log in as Admin and open **Dashboard** (`/fr/dashboard`): click any KPI card, country/level/month/employee chart bar, attention count, or application metric to open `/students` with matching filters and confirm identical counts.
2. On `/students` (with any filters active) or `/activity`, click **Export CSV** and open the downloaded file in Excel to verify Arabic rendering, masked passports (`••••XX`), formula-prefix protection, and the new `export` row in `/activity`.
3. Log in as an Employee and open **Dashboard**: verify only your own students' counts and needs-attention lists appear, and confirm `/api/exports/students` returns `403`.
