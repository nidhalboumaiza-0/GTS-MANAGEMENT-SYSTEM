# Staff Feature

Admin-only management of staff accounts: listing with student counts, creating accounts with one-time temporary passwords, editing name/role, resetting passwords, and disabling (with optional student reassignment) or re-enabling access.

## Public Entry Points (`index.ts` & `queries.ts`)
- Components: `StaffTable`, `StaffDetailView`
- Actions: `createStaffAction`, `updateStaffAction`, `resetStaffPasswordAction`, `disableStaffAction`, `enableStaffAction`
- Server queries (`queries.ts`): `getStaffList`, `getStaffDetail`

## Tables Used
- `profiles`, `students` (assignment counts and reassignment), `countries`, `levels`
- Supabase Auth Admin API via `createAdminClient()`
