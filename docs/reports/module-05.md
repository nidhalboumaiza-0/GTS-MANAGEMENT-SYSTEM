# Module 5 Report — Staff Management and Audit Trail

## 1. Summary
- **Module 4 review fixes** (committed separately as `9f453e2`):
  - Restricted `public.complete_password_change(target_user_id uuid)` to `service_role` only (revoked from `public`, `authenticated`, and `anon`), updated `changePasswordAction` to call it via `createAdminClient()` only after `supabase.auth.updateUser` succeeds, and added an RLS test confirming direct user RPC calls fail.
  - Wrapped `getStaffSession` in React `cache()` in [src/lib/auth/guards.ts](file:///F:/GTS%20Management/src/lib/auth/guards.ts).
- **Module 5 implementation**:
  - Extended `activity_log` in [supabase/migrations/20261217240000_module5_audit_trail.sql](file:///F:/GTS%20Management/supabase/migrations/20261217240000_module5_audit_trail.sql) with `student_id`, `changes` (`before`/`after` per field), masked `passport_number` (`••••xx` via `mask_sensitive_text()`), strict append-only protection (`BEFORE UPDATE OR DELETE` trigger blocking everyone including `service_role`), configuration table triggers, and `sign_in` / `sign_out` / `password_changed` / `password_reset` logging in `log_activity()`.
  - Built admin-only staff management under `src/features/staff/` and `/[locale]/staff` + `/[locale]/staff/[id]` (create account with one-time temporary password dialog, edit name/role, reset password with one-time temporary password, disable with auth ban + optional student reassignment, re-enable, student count per employee, Overview tab, and multilingual **History** tab with action, student, and `Africa/Tunis` date filters and item links).

## 2. Files Created, Changed, or Deleted & Migrations Added

### Migrations
- [supabase/migrations/20261217230000_module4_review_fixes.sql](file:///F:/GTS%20Management/supabase/migrations/20261217230000_module4_review_fixes.sql) (committed in `9f453e2`)
- [supabase/migrations/20261217240000_module5_audit_trail.sql](file:///F:/GTS%20Management/supabase/migrations/20261217240000_module5_audit_trail.sql)

### Features & App Files
- [src/features/activity/constants.ts](file:///F:/GTS%20Management/src/features/activity/constants.ts)
- [src/features/activity/types.ts](file:///F:/GTS%20Management/src/features/activity/types.ts)
- [src/features/activity/format-values.ts](file:///F:/GTS%20Management/src/features/activity/format-values.ts)
- [src/features/activity/format-activity.ts](file:///F:/GTS%20Management/src/features/activity/format-activity.ts)
- [src/features/activity/queries.ts](file:///F:/GTS%20Management/src/features/activity/queries.ts)
- [src/features/activity/components/activity-filters-bar.tsx](file:///F:/GTS%20Management/src/features/activity/components/activity-filters-bar.tsx)
- [src/features/activity/components/activity-event-card.tsx](file:///F:/GTS%20Management/src/features/activity/components/activity-event-card.tsx)
- [src/features/activity/components/activity-history-panel.tsx](file:///F:/GTS%20Management/src/features/activity/components/activity-history-panel.tsx)
- [src/features/activity/index.ts](file:///F:/GTS%20Management/src/features/activity/index.ts)
- [src/features/staff/types.ts](file:///F:/GTS%20Management/src/features/staff/types.ts)
- [src/features/staff/schemas.ts](file:///F:/GTS%20Management/src/features/staff/schemas.ts)
- [src/features/staff/queries.ts](file:///F:/GTS%20Management/src/features/staff/queries.ts)
- [src/features/staff/actions.ts](file:///F:/GTS%20Management/src/features/staff/actions.ts)
- [src/features/staff/components/create-staff-dialog.tsx](file:///F:/GTS%20Management/src/features/staff/components/create-staff-dialog.tsx)
- [src/features/staff/components/edit-staff-dialog.tsx](file:///F:/GTS%20Management/src/features/staff/components/edit-staff-dialog.tsx)
- [src/features/staff/components/temporary-password-dialog.tsx](file:///F:/GTS%20Management/src/features/staff/components/temporary-password-dialog.tsx)
- [src/features/staff/components/reset-password-dialog.tsx](file:///F:/GTS%20Management/src/features/staff/components/reset-password-dialog.tsx)
- [src/features/staff/components/disable-staff-dialog.tsx](file:///F:/GTS%20Management/src/features/staff/components/disable-staff-dialog.tsx)
- [src/features/staff/components/staff-columns.tsx](file:///F:/GTS%20Management/src/features/staff/components/staff-columns.tsx)
- [src/features/staff/components/staff-table.tsx](file:///F:/GTS%20Management/src/features/staff/components/staff-table.tsx)
- [src/features/staff/components/staff-header-card.tsx](file:///F:/GTS%20Management/src/features/staff/components/staff-header-card.tsx)
- [src/features/staff/components/staff-overview-tab.tsx](file:///F:/GTS%20Management/src/features/staff/components/staff-overview-tab.tsx)
- [src/features/staff/components/staff-detail-view.tsx](file:///F:/GTS%20Management/src/features/staff/components/staff-detail-view.tsx)
- [src/features/staff/index.ts](file:///F:/GTS%20Management/src/features/staff/index.ts)
- [src/app/[locale]/(app)/staff/page.tsx](file:///F:/GTS%20Management/src/app/[locale]/(app)/staff/page.tsx)
- [src/app/[locale]/(app)/staff/loading.tsx](file:///F:/GTS%20Management/src/app/[locale]/(app)/staff/loading.tsx)
- [src/app/[locale]/(app)/staff/error.tsx](file:///F:/GTS%20Management/src/app/[locale]/(app)/staff/error.tsx)
- [src/app/[locale]/(app)/staff/[id]/page.tsx](file:///F:/GTS%20Management/src/app/[locale]/(app)/staff/[id]/page.tsx)
- [src/app/[locale]/(app)/staff/[id]/loading.tsx](file:///F:/GTS%20Management/src/app/[locale]/(app)/staff/[id]/loading.tsx)
- [src/app/[locale]/(app)/staff/[id]/error.tsx](file:///F:/GTS%20Management/src/app/[locale]/(app)/staff/[id]/error.tsx)
- [src/app/[locale]/(app)/layout.tsx](file:///F:/GTS%20Management/src/app/[locale]/(app)/layout.tsx) (added admin-only `staff` nav item)
- [src/components/layout/app-shell.tsx](file:///F:/GTS%20Management/src/components/layout/app-shell.tsx) (added `staff` nav key/icon and prefix active matching)
- [src/features/auth/actions.ts](file:///F:/GTS%20Management/src/features/auth/actions.ts) (added `sign_in` and `sign_out` logging via `log_activity()`)
- [src/styles/tokens.css](file:///F:/GTS%20Management/src/styles/tokens.css) (updated z-index token ordering so `--scale-z-dropdown` sits above `--scale-z-modal`)
- [src/lib/supabase/database.types.ts](file:///F:/GTS%20Management/src/lib/supabase/database.types.ts) (regenerated via `npm run db:types`)
- [messages/fr.json](file:///F:/GTS%20Management/messages/fr.json), [messages/en.json](file:///F:/GTS%20Management/messages/en.json), [messages/ar.json](file:///F:/GTS%20Management/messages/ar.json)

### Tests & Tooling
- [tests/unit/activity-format.test.ts](file:///F:/GTS%20Management/tests/unit/activity-format.test.ts)
- [tests/rls/database-security.test.ts](file:///F:/GTS%20Management/tests/rls/database-security.test.ts)
- [tests/e2e/staff-audit.spec.ts](file:///F:/GTS%20Management/tests/e2e/staff-audit.spec.ts)
- [playwright.config.ts](file:///F:/GTS%20Management/playwright.config.ts)

## 3. Commands Run (after final edits)
- `npx --no-install supabase db push --remote --dry-run --password $env:SUPABASE_DB_PASSWORD --yes --agent yes` → exit 0 (`20261217240000_module5_audit_trail.sql`)
- `npx --no-install supabase db push --remote --password $env:SUPABASE_DB_PASSWORD --yes --agent yes` → exit 0
- `npm run db:types` → exit 0
- Static token & RTL scan on `src/features/staff`, `src/features/activity`, and `src/app/[locale]/(app)/staff` → `STATIC_SCAN_OK` (exit 0)
- `npm run lint` → exit 0 (0 errors, 0 warnings)
- `npm run typecheck` → exit 0
- `npm run test` → exit 0 (`4` test files, `15` passed: `activity-format.test.ts` 2, `utils.test.ts` 1, `messages.test.ts` 3, `database-security.test.ts` 9)
- `npm run build` → exit 0 (compiled all routes including `/[locale]/staff` and `/[locale]/staff/[id]`)
- `npm run test:e2e` → exit 0 (`1 passed` in `tests/e2e/staff-audit.spec.ts`)

## 4. "Done when" Checklist
- [x] **Module 4 review fixes and tests pass**: `complete_password_change(uuid)` is `service_role`-only, direct authenticated RPC fails in `tests/rls/database-security.test.ts` (`protects must_change_password and enforces log_activity() allow-list`), and `getStaffSession` is wrapped in React `cache()`.
- [x] **New employee must change password at first login**: Verified in `tests/e2e/staff-audit.spec.ts` (`createStaffAction` -> `must_change_password = true` -> first sign-in lands on `/en/change-password`).
- [x] **Disabled employee is logged out at next request**: Verified in `tests/e2e/staff-audit.spec.ts` (reloading active employee page after admin disables/bans account redirects to `/en/login`).
- [x] **Every action of a test employee appears in their History with exact before/after values**: Verified in `tests/rls/database-security.test.ts`, `tests/unit/activity-format.test.ts`, and `tests/e2e/staff-audit.spec.ts` across `en`, `fr`, and `ar` RTL (`Received → Validated`, masked `passport_number` `••••11 → ••••99`, no plaintext passport).
- [x] **Nobody can edit or delete a log entry, not even the admin**: Verified in `tests/rls/database-security.test.ts` (`UPDATE` and `DELETE` fail for both `adminUser.client` and `adminService` via `trg_prevent_activity_log_mutation`).
- [x] **`lint`, `typecheck`, `test`, and `build` pass**: All exited 0 after final edits.

## 5. Skills Used and for What
- `ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/SKILL.md`): Queried `"staff management admin table action modal"` and `"activity log timeline filter history"` via `python .agents/skills/ui-ux-pro-max/scripts/search.py`; applied responsive table/card patterns, z-index layering, visible focus states, and wrapping filter collections.
- `backend-patterns` (`C:\Users\Nidhal\.gemini\config\plugins\ecc\skills\backend-patterns\SKILL.md`): Applied server-side repository/query separation (`queries.ts`), validation (`schemas.ts`), and `actions.ts` boundaries.
- `verification-before-completion` (`C:\Users\Nidhal\.gemini\config\skills\verification-before-completion\SKILL.md`): Verified build, E2E, RLS/unit suites, lint, and typecheck after final edits.

## 6. Differences from SPEC & Decisions Taken
- **Dropped `activity_log.actor_id` foreign key and omitted FK on `activity_log.student_id`**: Because `trg_prevent_activity_log_mutation` rejects all `UPDATE`/`DELETE` statements even for internal FK actions (`ON DELETE SET NULL`), keeping an FK on `actor_id` or `student_id` would block permanent student deletion (rule 14) and test-user cleanup. Both columns remain indexed UUIDs and display names are snapshotted in `details` (`student_name`, `target_name`).
- **Z-index token layering fix**: Updated `--scale-z-dropdown` (`50`) above `--scale-z-modal` (`40`) and `--scale-z-overlay` (`30`) in [src/styles/tokens.css](file:///F:/GTS%20Management/src/styles/tokens.css) after Playwright caught the `Dialog` overlay intercepting clicks on a portaled `Select` inside `DisableStaffDialog`.
- **Client/server module boundary**: Kept `getStaffList`, `getStaffDetail`, and `getActivityHistory` (`"server-only"`) out of client-imported `index.ts` barrels so Client Components (`StaffDetailView`) cleanly consume `ActivityHistoryPanel` and pure formatters without pulling `"server-only"` into Turbopack client bundles.

## 7. Problems, Known Limits, and Open Questions
- **Student links in History tab**: Activity lines referencing students link to `/students/[id]`, which will be implemented in Module 7. Deleted students render as plain text without a broken link.
- **Staff list email lookup**: `getStaffList` calls `auth.admin.listUsers({ page, perPage: 1000 })`; sufficient for agency staff scale, and paginates if >1000 users ever exist.
- **Clean tree check**: Existing local edits outside Module 5 (`AGENTS.md`, `docs/SPEC.md`, `universities_tunisian_students.json`) were left untouched in the working tree and excluded from the Module 5 commit.

## 8. Manual Steps Required
- None new for Module 5 (if you have not yet done the Module 4 step of turning off **"Allow new users to sign up"** in Supabase Dashboard → Authentication → User Signups, remember to complete that).

## 9. How to Test It Yourself (PowerShell)
1. Start the app (`npm run dev` or `npm run build && npm run start`).
2. Sign in at `http://localhost:3000/fr/login` with your director account.
3. Open **Équipe / Staff / الفريق** (`http://localhost:3000/fr/staff`):
   - Create an employee and copy the one-time temporary password.
   - Sign in as that employee in an incognito window → confirm you are sent to `/fr/change-password`.
   - As admin, open the employee's **Historique / History / السجل** tab (`http://localhost:3000/fr/staff/<id>?tab=history`) in `fr`, `en`, and `ar` and test the action, student, and date filters.
   - Disable the employee (optionally reassigning students if any) and confirm their next page reload signs them out to `/login`.
4. Run automated checks:
   ```powershell
   npm run lint
   npm run typecheck
   npm run test
   npm run test:e2e
   ```
