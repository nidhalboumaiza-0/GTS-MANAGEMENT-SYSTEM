# Activity Feature

Provides read-only formatting, filtering (employee, student, action, date range), timeline rendering, and admin-only CSV export for `activity_log` audit records (`before -> after` changes and masked sensitive values).

## Public exports (`index.ts`)
- Views: `ActivityHistoryPanel`
- Helpers/types: `formatActivityEntry`, `formatActivityValue`, `parseChangesMap`, activity types

## Server queries & exports
- `getActivityHistory(locale, filters, mode)`
- `generateActivityCsvExport(locale, filters)` (admin-only, logged via `log_activity('export', ...)`)

## Tables
- `activity_log` (append-only, admin read via RLS; sensitive fields masked at write time)
