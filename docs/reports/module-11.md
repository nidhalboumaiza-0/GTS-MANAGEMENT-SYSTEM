# Module 11 Report: Student Application Email Passwords

## 1. Summary
Implemented Module 11 (**encrypted student application email credentials**):
- Validated that `CREDENTIALS_ENCRYPTION_KEY` in `.env.local` is a valid 32-byte base64 key without printing its value, and verified `.env.example` includes `CREDENTIALS_ENCRYPTION_KEY=` (empty).
- Added the `public.student_credentials` table (`student_id` unique with `ON DELETE CASCADE`, `email`, `encrypted_password`, `iv`, `auth_tag`, `updated_by`, `updated_at`) with RLS enabled, privileges revoked from `anon`/`authenticated`, and zero client RLS policies so only server-authenticated `SECURITY DEFINER` RPCs (`get_student_credential_summary`, `read_student_credential_encrypted`, `upsert_student_credential`) can access rows after verifying `public.is_active_staff()`.
- Implemented AES-256-GCM encryption/decryption in `src/lib/crypto/` (`server-only`, `node:crypto`, random 12-byte IV per save, 16-byte GCM auth tag, sanitized error messages that never leak keys or passwords).
- Added the `"Application email"` card (`ApplicationEmailCard` + `EditCredentialsDialog`) on the student file's `Application` tab: every active staff member can set, change, reveal in 1 click (eye button), and copy the email or password; disabled employees are blocked.
- Audited `student_credentials_set`, `student_credentials_changed`, and `student_credentials_viewed` in `activity_log` (actor + student only; never the password, ciphertext, email details, CSV exports, search, URLs, AI requests, or logs).

## 2. Files Created, Changed, or Deleted, and Migrations Added
### Migrations Added
- `supabase/migrations/20261218100000_module11_student_credentials.sql`

### Files Created
- `src/lib/crypto/credentials.ts`
- `src/lib/crypto/index.ts`
- `src/features/credentials/types.ts`
- `src/features/credentials/schemas.ts`
- `src/features/credentials/service.ts`
- `src/features/credentials/queries.ts`
- `src/features/credentials/actions.ts`
- `src/features/credentials/components/application-email-card.tsx`
- `src/features/credentials/components/edit-credentials-dialog.tsx`
- `src/features/credentials/index.ts`
- `tests/unit/crypto-credentials.test.ts`
- `tests/rls/credentials-module11.test.ts`
- `tests/e2e/student-credentials.spec.ts`
- `docs/reports/module-11.md`

### Files Changed
- `src/app/[locale]/(app)/students/[id]/page.tsx` (loads safe `getStudentCredentialSummary`)
- `src/features/students/components/student-detail-view.tsx` (renders `ApplicationEmailCard` on the `Application` tab)
- `src/features/activity/constants.ts`, `src/features/activity/format-activity.ts`, `src/features/activity/components/activity-event-card.tsx` (action keys, summary formatting, and `KeyRound` icon for credential events)
- `src/lib/supabase/database.types.ts` (regenerated from remote schema)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (added `credentials` namespace and `activity.actions` / `activity.messages` entries)
- `playwright.config.ts` (increased per-test timeout from `60_000` ms to `90_000` ms for sequential remote Supabase E2E runs)

## 3. Commands Run
- `npx supabase db push --remote --yes`: pushed `20261218100000_module11_student_credentials.sql` cleanly (`Command exited with code 0`).
- `npm run db:types`: regenerated `src/lib/supabase/database.types.ts`.
- `npm run lint`: passed (`eslint --max-warnings 0`, `0` errors, `0` warnings).
- `npm run typecheck`: passed (`next typegen && tsc --noEmit`).
- `npm run test`: passed (`26` files, `77/77` tests passed across unit and RLS suites, including `tests/unit/crypto-credentials.test.ts` and `tests/rls/credentials-module11.test.ts`).
- `npm run build`: passed (`next build`, `80/80` static/route outputs).
- `npm run test:e2e`: passed (`11/11` Playwright specs passed sequentially in `3.6m`, `workers: 1`).
- Line-count check across `src/`, `tests/`, `scripts/` (excluding generated `database.types.ts`): all files `<= 249` lines (under the 300-line limit).
- `node scripts/cleanup-test-accounts.ts`: verified zero leaked test accounts remain (only the `5` kept demo employee accounts).

## 4. "Done When" Checklist
- **Database holds only encrypted values:** Done — `student_credentials` stores `encrypted_password`, `iv` (12-byte base64), and `auth_tag` (16-byte base64); verified in `tests/rls/credentials-module11.test.ts`.
- **No direct client access (`student_credentials` RLS):** Done — RLS enabled with zero policies and `REVOKE ALL` from `anon`/`authenticated`; verified for admin, two active employees, and disabled employee in `tests/rls/credentials-module11.test.ts`.
- **Any active staff member sees/copies/sets/changes the password in 1 click; disabled employee cannot:** Done — initial RSC payload only passes `StudentCredentialSummary` (no ciphertext/plaintext); clicking the eye button reveals the decrypted password via `revealStudentCredentialAction` in 1 click, even for another employee's student; disabled staff are rejected in both Node service guards and SQL `is_active_staff()` checks (`tests/rls/credentials-module11.test.ts` and `tests/e2e/student-credentials.spec.ts`).
- **Every view, set, and change is logged without the password:** Done — `read_student_credential_encrypted` and `upsert_student_credential` insert `student_credentials_viewed`, `student_credentials_set`, and `student_credentials_changed` with empty `changes` and only `{ student_name }` in `details`; verified in RLS and E2E tests.
- **Lint (0 warnings), typecheck, test, build, test:e2e pass sequentially; no file > 300 lines:** Done.

## 5. Skills Used
- `.agents/skills/ui-ux-pro-max/SKILL.md` (`"password reveal form input" --domain ux`, `"icon button accessible label" --domain icons`): added visible form labels with `type="email"` for email input, accessible show/hide password eye toggles (`aria-label` + `aria-pressed`) on both the `Application email` card and the edit dialog, and semantic `aria-hidden="true"` icons paired with explicit accessible button labels.

## 6. Differences from SPEC and Decisions Taken
- Used `SECURITY DEFINER` PostgreSQL RPCs gated by `is_active_staff()` for reading/writing `student_credentials` instead of calling `createAdminClient()` inside feature actions, honoring `AGENTS.md`'s rule keeping `SUPABASE_SECRET_KEY` scoped strictly to staff management and scheduled jobs while keeping client access completely locked down (`REVOKE ALL` + RLS enabled with zero policies).
- Synced `students.application_email` inside `upsert_student_credential` when the saved email differs so the `Identity and contact` field on the same tab stays consistent with the `Application email` card.
- Raised Playwright `timeout` in `playwright.config.ts` from `60_000` ms to `90_000` ms after multi-actor remote Supabase tests hit `60s` edge latency.

## 7. Problems, Known Limits, and Open Questions
- Added `vi.mock("server-only", () => ({}))` inside the two new Vitest files (`tests/unit/crypto-credentials.test.ts` and `tests/rls/credentials-module11.test.ts`) so Vitest can import server-only crypto/credential modules in Node without modifying shared `vitest.config.mts`.
- Clipboard reading in headless browsers requires explicit clipboard permissions (granted cleanly in `tests/e2e/student-credentials.spec.ts`); on manual browser usage, `Copy` shows a friendly error toast if the browser denies clipboard access.

## 8. Manual Steps Required
- None (`CREDENTIALS_ENCRYPTION_KEY` is already set in `.env.local` and `20261218100000_module11_student_credentials.sql` is already pushed to `qefnicuuhtnakbuiujuq`).

## 9. How to Test Yourself
1. Log in as any active employee (even one not assigned to a given student) and open a student page (`/fr/students/<id>`) on the default **Application** tab.
2. In the **E-mail de candidature** card, click **Définir**, enter an email and password, and save. Confirm the password renders as dots (`••••••••••••`).
3. Click the **eye button** once to reveal the password, and click **Copier** next to the email and password.
4. Click **Modifier** to change the password, then log in as Admin and open the student's **Historique** tab (or `/fr/activity`) to confirm set, viewed, and changed log entries appear without exposing any password.
