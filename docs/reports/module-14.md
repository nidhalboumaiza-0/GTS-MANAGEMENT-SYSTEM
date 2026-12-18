# Module 14 Report — Email Inbox Sync

## 1. Summary
Implemented read-only IMAP email ingestion and student email tabs (without AI classification, reserved for Module 15). Forwarded messages are fetched via `imapflow` (`imap.gmail.com:993`, TLS, `readOnly: true` / `BODY.PEEK`), parsed with `mailparser` into plain text, matched to students in strict header order (`Delivered-To`, `X-Forwarded-For`, `X-Forwarded-To`, `To`, `Cc`) prioritizing `students.application_email` over personal `students.email`, linked to matching university `applications` via `email_domains`, guarded against restricted emails (verification codes, password resets, forwarding confirmations in `fr`/`en`/`ar`), streamed on demand for attachments without storing binaries, and pruned by `email_retention_months`.

## 2. Files Created, Changed or Deleted, and Migrations Added

### Package Licenses Verified Before Install
- `imapflow` (`2.15.0`, pinned exact): **MIT** (`https://imapflow.com/` / `https://github.com/postalsys/imapflow.git`)
- `mailparser` (`3.15.5`, pinned exact): **MIT** (`https://github.com/nodemailer/mailparser#readme` / `https://github.com/nodemailer/mailparser.git`)
- `@types/mailparser` (`3.10.0` npm / `3.9.0` installed package metadata, devDependency pinned exact): **MIT** (`https://github.com/DefinitelyTyped/DefinitelyTyped.git`)

### Migration
- [20261218190000_module14_emails.sql](file:///f:/GTS%20Management/supabase/migrations/20261218190000_module14_emails.sql) (pushed to remote project `qefnicuuhtnakbuiujuq`):
  - Created `emails`, `email_reads`, and `sync_runs` tables with partial/lookup indexes and `set_emails_updated_at` trigger.
  - RLS policies:
    - `emails`: active staff (`is_active_staff()`) read non-restricted student-matched emails (`NOT is_restricted AND student_id IS NOT NULL`), following existing student visibility rules; admins (`is_admin()`) read all including unmatched and restricted; disabled staff and anon read zero rows; direct authenticated mutations blocked.
    - `email_reads`: active staff manage only their own read markers (`user_id = auth.uid()`) on permitted emails.
    - `sync_runs`: admin SELECT only; writes by `service_role` only.
  - Extended `log_activity` allow-list with `email_assigned`, `email_sync_run`, `email_retention_pruned`, and `email_attachment_viewed`.

### Created
- Core & sync engine: [types.ts](file:///f:/GTS%20Management/src/features/emails/types.ts), [schemas.ts](file:///f:/GTS%20Management/src/features/emails/schemas.ts), [parser.ts](file:///f:/GTS%20Management/src/features/emails/parser.ts), [matching.ts](file:///f:/GTS%20Management/src/features/emails/matching.ts), [imap-client.ts](file:///f:/GTS%20Management/src/features/emails/imap-client.ts), [sync.ts](file:///f:/GTS%20Management/src/features/emails/sync.ts), [attachment-stream.ts](file:///f:/GTS%20Management/src/features/emails/attachment-stream.ts), [queries.ts](file:///f:/GTS%20Management/src/features/emails/queries.ts), [actions.ts](file:///f:/GTS%20Management/src/features/emails/actions.ts), [index.ts](file:///f:/GTS%20Management/src/features/emails/index.ts).
- UI components: [email-body-viewer.tsx](file:///f:/GTS%20Management/src/features/emails/components/email-body-viewer.tsx), [student-emails-tab.tsx](file:///f:/GTS%20Management/src/features/emails/components/student-emails-tab.tsx), [assign-email-dialog.tsx](file:///f:/GTS%20Management/src/features/emails/components/assign-email-dialog.tsx), [admin-emails-view.tsx](file:///f:/GTS%20Management/src/features/emails/components/admin-emails-view.tsx), [inbox-sync-view.tsx](file:///f:/GTS%20Management/src/features/emails/components/inbox-sync-view.tsx).
- Routes & API handlers: [emails page](file:///f:/GTS%20Management/src/app/%5Blocale%5D/%28app%29/emails/page.tsx), [config inbox page](file:///f:/GTS%20Management/src/app/%5Blocale%5D/%28app%29/config/inbox/page.tsx), [sync cron route](file:///f:/GTS%20Management/src/app/api/jobs/sync/route.ts), [attachment streaming route](file:///f:/GTS%20Management/src/app/api/emails/%5Bid%5D/attachments/%5Bpart%5D/route.ts).
- Fixtures & tests: 8 `.eml` fixtures under [tests/fixtures/emails/](file:///f:/GTS%20Management/tests/fixtures/emails), [emails-parser-and-matching.test.ts](file:///f:/GTS%20Management/tests/unit/emails-parser-and-matching.test.ts), [emails-module14.test.ts](file:///f:/GTS%20Management/tests/rls/emails-module14.test.ts), [emails-sync-and-inbox.spec.ts](file:///f:/GTS%20Management/tests/e2e/emails-sync-and-inbox.spec.ts).

### Changed
- [package.json](file:///f:/GTS%20Management/package.json), [package-lock.json](file:///f:/GTS%20Management/package-lock.json), [next.config.ts](file:///f:/GTS%20Management/next.config.ts) (`serverExternalPackages: ["imapflow", "mailparser"]`), [database.types.ts](file:///f:/GTS%20Management/src/lib/supabase/database.types.ts).
- [student detail page](file:///f:/GTS%20Management/src/app/%5Blocale%5D/%28app%29/students/%5Bid%5D/page.tsx), [student-detail-view.tsx](file:///f:/GTS%20Management/src/features/students/components/student-detail-view.tsx), [app layout](file:///f:/GTS%20Management/src/app/%5Blocale%5D/%28app%29/layout.tsx), [sidebar-nav-list.tsx](file:///f:/GTS%20Management/src/components/layout/sidebar-nav-list.tsx), [config-section-nav.tsx](file:///f:/GTS%20Management/src/features/config/components/config-section-nav.tsx), [command-palette-helpers.tsx](file:///f:/GTS%20Management/src/features/students/components/command-palette-helpers.tsx), [activity/constants.ts](file:///f:/GTS%20Management/src/features/activity/constants.ts), [activity/format-activity.ts](file:///f:/GTS%20Management/src/features/activity/format-activity.ts).
- Translations & E2E timeout tweak: [fr.json](file:///f:/GTS%20Management/messages/fr.json), [en.json](file:///f:/GTS%20Management/messages/en.json), [ar.json](file:///f:/GTS%20Management/messages/ar.json), [documents-checklist.spec.ts](file:///f:/GTS%20Management/tests/e2e/documents-checklist.spec.ts) (`30_000` timeout on two-file Storage upload).

## 3. Commands Run
- `npx supabase db push --remote --yes` + `npm run db:types`: exited `0`.
- `npm run lint` (`eslint --max-warnings 0`): passed (`0` errors, `0` warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`): passed (`0` errors).
- `npm run test` (`vitest run`, after last `src/` change): passed — **42 test files passed (117 tests)** in `191.87s`.
- `npm run build` (`next build`, after last `src/` change): passed cleanly.
- `npm run test:e2e` (`playwright test`, sequential `workers: 1`): passed — **15/15 specs passed** in `5.6m` ([emails-sync-and-inbox.spec.ts](file:///f:/GTS%20Management/tests/e2e/emails-sync-and-inbox.spec.ts) passed in `21.7s`).
- Hygiene & cleanup: `FILES_OVER_300=0` in `src/` (excluding `database.types.ts`), `BUNDLE_SECRET_MATCHES=0` in `.next/static`, `npx tsx scripts/cleanup-test-accounts.ts --confirm` removed the remaining `e2e-dm-adm-*` temporary test account and left only the 5 permanent demo employee accounts.

## 4. "Done when" Checklist
| Criterion | Status | Evidence |
| --- | --- | --- |
| Read-only IMAP (`imapflow`, `imap.gmail.com:993`, TLS, `BODY.PEEK`) behind interface + in-memory fake | Done | `src/features/emails/imap-client.ts`, `tests/rls/emails-module14.test.ts` |
| Realistic `.eml` fixtures (`fr`, `en`, `it`, `es`, Campus France, restricted, HTML-only, PDF attachment, unmatched) parsed once idempotently | Done | `tests/fixtures/emails/*`, `tests/unit/emails-parser-and-matching.test.ts`, `tests/rls/emails-module14.test.ts` |
| `UIDVALIDITY` change handling & matching priority (`application_email` then personal `email` across forwarding headers + `matched_by`) | Done | `src/features/emails/matching.ts`, `src/features/emails/sync.ts`, `tests/unit/emails-parser-and-matching.test.ts`, `tests/rls/emails-module14.test.ts` |
| Restricted verification code / reset / Gmail forwarding emails & unmatched emails admin-only | Done | `20261218190000_module14_emails.sql`, `tests/rls/emails-module14.test.ts`, `tests/e2e/emails-sync-and-inbox.spec.ts` |
| Student `Emails` tab with unread badge, read/unread toggle, plain text without HTML/remote images, pagination, on-demand attachment streaming | Done | `student-emails-tab.tsx`, `email-body-viewer.tsx`, `attachment-stream.ts`, `tests/rls/emails-module14.test.ts`, `tests/e2e/emails-sync-and-inbox.spec.ts` |
| `/api/jobs/sync` (`CRON_SECRET` SHA-256 `timingSafeEqual`), `/config/inbox` `"Inbox not configured"` & `"Sync now"`, `sync_runs`, retention pruning | Done | `src/app/api/jobs/sync/route.ts`, `inbox-sync-view.tsx`, `pruneExpiredEmailBodies`, `tests/rls/emails-module14.test.ts` |
| Lint (`0` warnings), typecheck, test, build, sequential E2E (`15/15`) pass; no file > 300 lines | Done | Verified across all checks above |

## 5. Skills Used
- **`ui-ux-pro-max`**: consulted `ux` domain (`inbox email list attachment badge empty state`) for contextual unread badges, active state styling, and guided empty states.
- **`verification-before-completion`**: verified lint, typecheck, full 42-file unit/RLS suite, production build, sequential 15/15 Playwright suite, `.next/static` secret check, and file-length limits.

## 6. Differences from SPEC and Decisions Taken
- **Email text retention pruning (`body_text = null`)**: clears `body_text` to `NULL` and sets `body_pruned_at` after `email_retention_months` instead of deleting `emails` rows, so a subsequent full resync on `UIDVALIDITY` change will not re-import expired email bodies.
- **`serverExternalPackages` + clean feature barrel**: added `["imapflow", "mailparser"]` to `serverExternalPackages` in `next.config.ts` and excluded server-only `queries.ts`/`sync.ts` from `@/features/emails` (`index.ts`) so client components stay decoupled from Node socket modules.

## 7. Problems, Known Limits and Open Questions
- **`INBOX_EMAIL` and `INBOX_APP_PASSWORD` are unset in `.env.local`**: real Gmail IMAP sync did not execute (`sync_runs` logs `"not_configured"` / `"Inbox not configured"` cleanly); all sync, `UIDVALIDITY`, and attachment streaming tests ran against `.eml` fixtures and `InMemoryInboxClient`.
- **`CRON_SECRET` is unset in `.env.local`**: `/api/jobs/sync` returns HTTP `503` until `CRON_SECRET` is set (and `401` on invalid bearer tokens).

## 8. Manual Steps Required
1. Set `INBOX_EMAIL`, `INBOX_APP_PASSWORD` (dedicated Gmail account with 2-Step Verification + App Password), and `CRON_SECRET` in `.env.local` and production environment variables.
2. Run a manual sync at `/fr/config/inbox` (**Sync now**) or trigger `/api/jobs/sync` with `Authorization: Bearer <CRON_SECRET>` (scheduled every 15 minutes in Module 19).

## 9. How to Test It Yourself
1. Open `/fr/config/inbox` as admin to inspect inbox status (`Inbox not configured` without env vars) and click **Synchroniser maintenant** to log a `sync_runs` entry.
2. Open `/fr/emails` (Unmatched & Restricted tabs) as admin, test student search & 1-click assignment, then confirm the assigned email appears under `/fr/students/[id]?tab=emails` with unread count badge, read/unread toggle, plain-text body, and Arabic RTL (`/ar/emails`).
3. Confirm an employee account sees **Accès refusé** on `/fr/emails` and `/fr/config/inbox` and views only non-restricted student-matched emails.
