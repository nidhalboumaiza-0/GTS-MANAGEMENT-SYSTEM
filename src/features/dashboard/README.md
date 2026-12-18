# Dashboard Feature

Displays role-aware KPI totals, ChartWrapper token visualizations, "needs attention" lists, application/fee analytics (per currency), and scholarship counts, with every metric linking to `/students` with matching Module 9 URL filters.

## Public exports (`index.ts`)
- Views: `AdminDashboardView`, `EmployeeDashboardView`, `DashboardSkeleton`
- Types: `DashboardBundle`, `AdminDashboardData`, `EmployeeDashboardData`

## Server queries (`queries.ts`)
- `getDashboardBundle(locale)` — calls `get_admin_dashboard_data` for admins or `get_employee_dashboard_data` for employees.

## SQL RPCs
- `get_admin_dashboard_data()` (`security invoker`, admin-only)
- `get_employee_dashboard_data()` (`security invoker`, active staff scoped to own students)
