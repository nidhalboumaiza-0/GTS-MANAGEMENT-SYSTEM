# Activity Feature

Provides read-only audit trail querying, multilingual event formatting (fr, en, ar) with masked sensitive fields, and the filterable timeline panel.

## Public Entry Points (`index.ts` & `queries.ts`)
- Components: `ActivityHistoryPanel`
- Formatting helpers: `formatActivityEntry`, `formatActivityValue`, `parseChangesMap`
- Server queries (`queries.ts`): `getActivityHistory`

## Tables Used
- `activity_log` (append-only; admin read)
- `profiles`, `countries`, `levels`, `students` (for filter options and localized display names)
