# Module 15 Report — Email Understanding with AI, Automatic Updates, Emails to Check & Notifications

## 1. Summary

Implemented AI-powered understanding for matched non-restricted emails (`AI_FAST_MODEL` Haiku first with single `AI_STRONG_MODEL` Sonnet escalation on low confidence `< 0.6` or ambiguous `other` responses), guarded against prompt injections and Rule 22 sensitive/financial/credential data, with automatic safe updates (`AI_AUTO_APPLY_THRESHOLD = 0.85`), one-click Undo (`email_ai_changes`), manual review queue (`/emails/to-check`), `student_tasks` management, and role-scoped in-app `notifications` with a header bell and scheduled reminder/digest jobs (`/api/jobs/sync`, `/api/jobs/reminders`).

## 2. Files Created, Changed, Deleted, and Migrations Added

### Migrations Added
- `supabase/migrations/20261218200000_module15_email_ai_tasks_notifications.sql` — Extended `emails` (`ai_attempts`, `last_error`, `dismiss_reason`, `ai_processed_at`, `proposed_changes`) and `student_files` (`ai_status_note`); created `student_tasks`, `email_ai_changes`, and `notifications` with RLS policies and immutability triggers; updated `log_applications_activity_event` trigger to avoid duplicate audit logs on AI updates; added `ai_apply_application_status` (`service_role` only) and `undo_email_ai_change` (`authenticated` via `can_edit_student`); extended `log_activity` allow-list.
- `supabase/migrations/20261218200100_notifications_unique_dedupe.sql` — Replaced partial index with full `UNIQUE (user_id, dedupe_key)` (`NULLS DISTINCT`) so idempotent `upsert` works natively via PostgREST.
- `supabase/migrations/20261218200200_allow_service_role_ai_spend_summary.sql` — Allowed `service_role` alongside active staff on `get_ai_monthly_spend_summary()` so cron classification jobs accurately enforce 80% warning and 100% monthly AI budget pause.

### Created Files
- `src/features/emails/ai/schemas.ts` — Zod schemas for 10 categories, extracted fields, safe proposals, review actions, and `AI_AUTO_APPLY_THRESHOLD = 0.85`.
- `src/features/emails/ai/classifier.ts` — Server-only classification with Rule 22 `assertSafeForAi`, prompt-injection wrapping (`<untrusted_email>`), Haiku-first execution, and single Sonnet escalation.
- `src/features/emails/ai/normalize-proposals.ts` — Pure proposal allow-listing & fallback normalization (never mutating financial payments or personal data) + auto-apply threshold check.
- `src/features/emails/ai/apply-changes.ts` — Applies allow-listed updates (`applications.status`, `student_tasks`, `student_files.ai_status_note`) with `email_ai_changes` and `activity_log` tracking.
- `src/features/emails/ai/classify-helpers.ts` — Context loading (using explicit `universities!applications_university_id_fkey` embed), budget notifications (80% / 100%), outcome notifications, and budget-paused fallback marking.
- `src/features/emails/ai/classify-job.ts` — Idempotent pending-email classification batch runner.
- `src/features/emails/ai/reminders-job.ts` — Deadline reminder notifications (`3 days` & `1 day` before `due_date`) and `08:00 Tunis` daily in-app digest job (outbound email digest skipped since no mail sender exists in v1).
- `src/features/emails/ai/actions.ts` — Server Actions for `undoEmailAiChangeAction`, `acceptEmailToCheckAction`, `dismissEmailToCheckAction`, `toggleStudentTaskAction`, and `createStudentTaskAction`.
- `src/features/emails/queries-to-check.ts` — Role-scoped `"Emails to check"` queries, count helper, and student tasks / AI changes queries.
- `src/features/emails/components/emails-to-check-view.tsx` & `src/features/emails/components/email-to-check-card.tsx` — Queue page UI with inline editable proposals, Accept, Dismiss with reason input, and expandable plain-text viewer.
- `src/features/emails/components/student-email-row-card.tsx` & `src/features/emails/components/student-tasks-card.tsx` — Student email AI summary/changes card with one-click Undo and student tasks panel with quick-add and AI badges.
- `src/features/notifications/{types.ts,queries.ts,actions.ts,index.ts}` & `src/features/notifications/components/notification-bell.tsx` — Header notification bell with `role="status"` unread badge, popover list, and mark-read actions.
- `src/lib/notifications/server.ts` & `src/lib/cron/auth.ts` — Server-only notification recipient scoping (`assigned_to` + active admins) and shared `CRON_SECRET` constant-time verification.
- `src/app/[locale]/(app)/emails/to-check/page.tsx` & `src/app/api/jobs/reminders/route.ts` — App Router page for `"Emails to check"` and cron endpoint for reminders & daily digest.
- `scripts/classify-sample.ts` — Optional manual CLI script using `ANTHROPIC_API_KEY` if configured.
- `tests/unit/email-ai-classifier.test.ts`, `tests/rls/email-ai-notifications-module15.test.ts`, `tests/e2e/email-ai-notifications.spec.ts`.

### Modified Files
- `src/app/api/jobs/sync/route.ts` & `src/features/emails/actions.ts` — Trigger idempotent AI classification right after inbox sync and update `sync_runs.summarised`.
- `src/features/emails/{index.ts,queries.ts,types.ts}` & `src/features/emails/components/student-emails-tab.tsx` — Attach AI metadata/changes and pass `canEdit`.
- `src/app/[locale]/(app)/layout.tsx`, `src/components/layout/app-shell.tsx`, `src/components/layout/sidebar-nav-list.tsx` — Render `NotificationBell` in the header and `/emails/to-check` badge item in the sidebar.
- `src/app/[locale]/(app)/students/[id]/page.tsx` & `src/features/students/components/student-detail-view.tsx` — Load and render `StudentTasksCard` on student overview.
- `src/features/activity/{constants.ts,format-activity.ts}` & `src/features/activity/components/{activity-event-card.tsx,activity-history-panel.tsx}` — Display explicit `"IA"/"AI"` badge when `details.by_ai === true` and localize Module 15 audit actions.
- `messages/{fr,en,ar}.json` & `src/lib/supabase/database.types.ts`.

## 3. Commands Run & Results (All Executed After Final Edits)

- `npm run lint` (`eslint --max-warnings 0`): **passed** (`0` errors, `0` warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (`0` errors).
- `npm run test` (`vitest run`): **passed** (`44` passed files / `44` total, `122` passed tests / `122` total).
- `npm run build` (`next build`): **passed** (`96/96` static/dynamic pages built cleanly).
- `npm run test:e2e` (`playwright test`, sequential `workers: 1`): **passed** (`16` passed specs / `16` total in `5.4m`).

## 4. "Done When" Checklist

| Requirement | Status | Verification Evidence |
| --- | --- | --- |
| Classification (10 types, Zod, FR summary, safe inputs, Haiku -> Sonnet once, prompt-injection & Rule 22 guard) | Done | `tests/unit/email-ai-classifier.test.ts` (4/4 tests) + `src/features/emails/ai/classifier.ts` |
| Auto updates (`AI_AUTO_APPLY_THRESHOLD = 0.85`), never money/delete/personal info, `email_ai_changes` + AI badge + Undo | Done | `tests/rls/email-ai-notifications-module15.test.ts` + `tests/e2e/email-ai-notifications.spec.ts` |
| Budget 100% pause queues emails to `"Emails to check"` with `"AI paused"` | Done | `tests/rls/email-ai-notifications-module15.test.ts` + `20261218200200_allow_service_role_ai_spend_summary.sql` |
| `/emails/to-check` page + sidebar badge, scoped to own students for employees & all for admin | Done | `src/features/emails/queries-to-check.ts` + `tests/e2e/email-ai-notifications.spec.ts` |
| `notifications` table + header bell + deadline reminders (3d/1d) + 08:00 Tunis daily digest | Done | `src/features/notifications/components/notification-bell.tsx` + `tests/rls/email-ai-notifications-module15.test.ts` |
| `/api/jobs/sync` & `/api/jobs/reminders` protected by `CRON_SECRET`, idempotent | Done | `tests/e2e/email-ai-notifications.spec.ts` + `tests/rls/email-ai-notifications-module15.test.ts` |
| Strict RLS (`notifications` own rows, `email_ai_changes` undo permission, `student_tasks` AI flag protected) | Done | `tests/rls/email-ai-notifications-module15.test.ts` |
| `fr`/`en`/`ar` translations, RTL, placeholders, light/dark tokens, no file > 300 lines | Done | `tests/unit/messages.test.ts`, `tests/unit/placeholders.test.ts`, `tests/unit/theme-and-contrast.test.ts`, `eslint --max-warnings 0` |

## 5. Skills Used

- **`ui-ux-pro-max`**: Queried UX guidance for notification bell, badge counts, undo patterns, and accessible status announcement (`role="status" aria-atomic="true"`, explicit Radix menu close on clear, token-only badges and contrast).
- **`verification-before-completion`**: Verified `lint`, `typecheck`, `vitest`, `next build`, sequential `playwright test`, and test-account cleanup after the final edits before writing this report.

## 6. Decisions Taken & Differences from `docs/SPEC.md`

- Kept `applications.status` strictly within `('preparing', 'submitted', 'accepted', 'refused', 'withdrawn')` instead of introducing a breaking `'interview'` enum value that would require updating dashboard/statistics SQL and charts; an `interview_invitation` auto-promotes `'preparing'` -> `'submitted'` and creates an `'interview'` task (`student_tasks`).
- Outbound email daily digest is skipped cleanly (in-app digest notification is delivered to the bell at/after `08:00 Tunis`) because no transactional outbound email service is configured in v1.
- Caught and fixed two live-environment issues during verification:
  1. Disambiguated `applications` -> `universities` embed (`universities!applications_university_id_fkey(name)`) since `applications` has both `university_id` and `platform_id` foreign keys.
  2. Granted `get_ai_monthly_spend_summary()` execution to `service_role` in `20261218200200_allow_service_role_ai_spend_summary.sql` so scheduled cron runs accurately read monthly spend and trigger budget pauses/warnings.

## 7. Known Limits & Open Questions

- Reading binary PDF/image email attachments directly in the AI classifier is currently limited to plain-text body classification + metadata; attachment streaming to Anthropic multimodal blocks can be layered into `classify-job.ts` after checking `INBOX_*` + live IMAP fixtures.
- Scheduled cron execution (`*/15` sync and `08:00 Tunis` reminders) is left for production deployment/Module 19; locally `/api/jobs/sync`, `/api/jobs/reminders`, and Admin `"Sync now"` invoke the same pipelines on demand.

## 8. Manual Setup Required by You

1. Set `ANTHROPIC_API_KEY`, `AI_FAST_MODEL` (`claude-haiku-5-5`), and `AI_STRONG_MODEL` (`claude-sonnet-5-5`) in `.env.local` (and production environment variables).
2. Configure your Anthropic Console monthly spending limit alongside the in-app budget in `/config/settings` (`ai_monthly_budget_usd`).
3. Ensure `CRON_SECRET` is set in production (and `.env.local` if calling `/api/jobs/sync` or `/api/jobs/reminders` locally).

## 9. How to Test It Yourself

1. Optionally run `npx tsx scripts/classify-sample.ts` once `ANTHROPIC_API_KEY` is configured in `.env.local` to verify live Claude structured classification on sample French email text.
2. Sign in as admin or an employee, check the notification bell in the header, open `/emails/to-check` from the sidebar to Accept/Dismiss queued items, and open a student's Overview/Emails tabs to inspect AI badges, toggle tasks, and click **Undo**.

## 10. Review Fixes (`fix: module 15 review findings`)

1. **Unambiguous application matching for status changes**:
   - Replaced the fallback to `applications[0]` in [normalize-proposals.ts](file:///f:/GTS%20Management/src/features/emails/ai/normalize-proposals.ts) with `resolveCertainApplication()`: an `application_status` change targets an application only when `emails.application_id` matches, the extracted university name matches **exactly one** student application, or the student has **exactly one** application. Any AI-supplied `applicationId` outside those rules is ignored.
   - When ambiguous across multiple applications, auto-apply is blocked (`shouldAutoApplyClassification` returns `false`), the email goes to `to_check`, and [email-to-check-card.tsx](file:///f:/GTS%20Management/src/features/emails/components/email-to-check-card.tsx) renders a required application picker `<Select>` before **Accept** is enabled. Task proposals may still be created with `application_id = null`.
2. **Retry cap (`AI_MAX_ATTEMPTS = 3`)**:
   - Added `AI_MAX_ATTEMPTS = 3` in [schemas.ts](file:///f:/GTS%20Management/src/features/emails/ai/schemas.ts) and updated [classify-job.ts](file:///f:/GTS%20Management/src/features/emails/ai/classify-job.ts) + [20261218210000_module15_review_fixes.sql](file:///f:/GTS%20Management/supabase/migrations/20261218210000_module15_review_fixes.sql) (`failed_final` constraint). Pending queries only read `ai_attempts < AI_MAX_ATTEMPTS`; hitting 3 failures sets `ai_status = 'failed_final'`, `review_status = 'to_check'`, notifies recipients once (`dedupe_key = email:<id>:failed_final`), and displays `"AI could not read this email"` (`fr`/`en`/`ar`).
3. **Human decision wins over AI**:
   - `acceptEmailToCheckAction` sets `ai_status = 'done'` (`review_status = 'confirmed'`) and `dismissEmailToCheckAction` sets `ai_status = 'skipped_human'` (`review_status = 'ignored'`), and [classify-job.ts](file:///f:/GTS%20Management/src/features/emails/ai/classify-job.ts) skips `confirmed` / `ignored` emails so the job never reclassifies human-reviewed messages.
4. **Undo safety**:
   - Updated `undo_email_ai_change` in [20261218210000_module15_review_fixes.sql](file:///f:/GTS%20Management/supabase/migrations/20261218210000_module15_review_fixes.sql) to verify the application's current `status` still equals `after_value` before restoring `before_value`, raising `'Changed since AI update'` otherwise and showing a localized error toast in [actions.ts](file:///f:/GTS%20Management/src/features/emails/ai/actions.ts).
5. **Verification after review fixes**:
   - `npm run lint`: passed (`0` errors, `0` warnings).
   - `npm run typecheck`: passed.
   - `npm run test` (`vitest run`): `45/45` files passed (`126/126` tests), including [email-ai-review-fixes.test.ts](file:///f:/GTS%20Management/tests/unit/email-ai-review-fixes.test.ts) (`4` unit tests) and [email-ai-notifications-module15.test.ts](file:///f:/GTS%20Management/tests/rls/email-ai-notifications-module15.test.ts).
   - `npm run build`: passed cleanly.
   - `npm run test:e2e` (`playwright test`, sequential `workers: 1`): `16/16` specs passed (`10.0m`).

