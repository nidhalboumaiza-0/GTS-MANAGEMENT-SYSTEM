# Module 15C Report — Corrections as Examples, Daily Digest, Last-Run Status & Attachment Reading

## 1. Summary
Module 15C closes the remaining Module 15 specification gaps alongside two test/process fixes:
- **Process & test isolation fixes**: Scoped `tests/rls/email-ai-notifications-module15.test.ts` to the test's own email IDs via `emailIds`, added the InitPlan RLS rule to `AGENTS.md`, and added a Vitest regression test (`tests/unit/sql-audit-regression.test.ts`) enforcing RLS, `search_path`, no `anon` execute grants, indexed FKs, and InitPlan-wrapped policies.
- **Corrections as examples**: Created `public.email_ai_corrections` (RLS enabled, all FKs indexed, server-only writes). Human edits on Accept (`accepted_edited`) and Dismiss (`dismissed`) record sanitized corrections. Up to 5 recent relevant corrections (same category or university first, stripped of emails/phones/passports/amounts) are injected into the classifier prompt *before* `<untrusted_email>`.
- **Daily digest page (`/digest`)**: Added to the sidebar and linked from the `08:00` Tunis `daily_digest` notification. Groups items by student (own students first, urgent first), shows category/urgency/auto-applied/deadline badges, supports an on-demand "show original text" toggle, and filters by date range, student, category, and urgent-only. Respects staff/admin visibility rules.
- **Last-run status & warning banner**: Reuses `sync_runs` (`status = 'completed'`, `error` column) to show `"Last successful run: <time>"` on `/emails/to-check`, `/digest`, and `/config/inbox`, plus an accessible, translated, session-dismissible warning banner (admin: in the app shell header; staff: on email pages) when the last run failed or no successful run occurred in the last 24 hours.
- **On-demand attachment reading**: Fetches up to 3 allowed attachments (`application/pdf`, `image/png`, `image/jpeg`, max 5 MB each) read-only from IMAP without storing them, skips financial/sensitive filenames or first-page text and restricted emails, records audit metadata in `emails.ai_attachment_meta`, only sends attachments when the body is short or mentions attachments, and retries text-only if the provider rejects file parts.

## 2. Files Created, Changed or Deleted, and Migrations Added
**Migration (applied to dev DB `qefnicuuhtnakbuiujuq`, types regenerated):**
- `supabase/migrations/20261220140000_module15c_corrections_and_attachments.sql` (creates `public.email_ai_corrections` with 4 FK indexes + InitPlan RLS policies; adds `public.emails.ai_attachment_meta jsonb`)

**Created:**
- `src/features/emails/ai/corrections.ts`
- `src/features/emails/ai/attachment-reader.ts` (includes pure `parseAttachmentsList` helper to avoid importing `next/navigation` in Node test environments)
- `src/features/emails/sync-status.ts`
- `src/features/emails/components/sync-status-banner.tsx`
- `src/features/emails/digest-queries.ts`
- `src/features/emails/components/daily-digest-view.tsx`
- `src/app/[locale]/(app)/digest/page.tsx`
- `tests/unit/sql-audit-regression.test.ts`
- `tests/unit/module15c-corrections-attachments.test.ts`
- `tests/rls/module15c-corrections-digest.test.ts`
- `tests/e2e/module-15c-digest-and-banner.spec.ts`

**Modified:**
- `AGENTS.md` (added InitPlan RLS rule)
- `src/lib/supabase/database.types.ts` (regenerated via `npm run db:types`)
- `src/features/emails/ai/classifier.ts` (corrections examples block before `<untrusted_email>`, file parts + text-only fallback)
- `src/features/emails/ai/classify-helpers.ts` (optional `attachments`, `imap_uid` on `PendingEmailRow`)
- `src/features/emails/ai/classify-job.ts` (optional `emailIds`, corrections loading, attachment reading & `ai_attachment_meta` persistence)
- `src/features/emails/ai/actions.ts` (records `accepted_edited` / `dismissed` corrections via `recordCorrectionHelper`)
- `src/features/emails/ai/reminders-job.ts` (`daily_digest` notification links to `/digest`)
- `src/components/layout/sidebar-nav-list.tsx` (`digest` nav item/icon)
- `src/app/[locale]/(app)/layout.tsx` (`/digest` sidebar entry, admin `SyncStatusBanner`)
- `src/app/[locale]/(app)/emails/to-check/page.tsx` (`LastRunStatusLine`, non-admin `SyncStatusBanner`)
- `src/app/[locale]/(app)/config/inbox/page.tsx` (`LastRunStatusLine`)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (`shell.nav.digest`, `emails.syncStatus`, `emails.digest`)
- `tests/rls/email-ai-notifications-module15.test.ts` (scoped `classifyPendingMatchedEmails` to `emailIds`)
- `tests/unit/module15-hardening.test.ts` (added mock `insert` on `email_ai_corrections`)

## 3. Commands Run (Real Results)
- `npx vitest run tests/rls/email-ai-notifications-module15.test.ts tests/unit/email-ai-review-fixes.test.ts tests/unit/module15-hardening.test.ts tests/unit/sql-audit-regression.test.ts`: **passed** (4/4 files, 7/7 tests, 24.43s)
- `npm run test` (`vitest run`): **passed** (54/54 files, 146/146 tests, 269.63s)
- `npm run test:e2e` (sequential, `workers: 1`): **17 passed, 1 failed** (7.9m) on the first run; the single failure was `tests/e2e/module-15c-digest-and-banner.spec.ts` (missing message key `emails.ai.categories` vs `emails.aiCategories` in `daily-digest-view.tsx`, and the inline dismiss button selector in the spec).
- After fixing both:
  - `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings)
  - `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors)
  - `npm run build` (`next build`): **passed** (102/102 static/dynamic routes compiled cleanly)
  - `npx playwright test tests/e2e/module-15c-digest-and-banner.spec.ts`: **passed** (1/1, 10.4s, zero `MISSING_MESSAGE` errors)
- `npx tsx scripts/cleanup-test-accounts.ts` (dry run): **passed** (only the 5 permanent demo employee accounts remain)

## 4. "Done when" Checklist
- [x] `email-ai-notifications-module15.test.ts` scoped to test-created IDs only — verified in full Vitest run (54/54).
- [x] `AGENTS.md` updated with InitPlan RLS rule & Vitest SQL audit regression test added — `tests/unit/sql-audit-regression.test.ts` passed.
- [x] Corrections saved on edited Accept / Dismiss and injected sanitized (max 5) before `<untrusted_email>` — verified by `module15c-corrections-attachments.test.ts`, `module15c-corrections-digest.test.ts`, and `module-15c-digest-and-banner.spec.ts`.
- [x] Daily digest page `/digest` in sidebar, grouped by student (own/urgent first), filters, original text toggle, FR/EN/AR + RTL, linked from `daily_digest` notification — verified by `module-15c-digest-and-banner.spec.ts`.
- [x] Last-run status shown on `/emails/to-check`, `/digest`, `/config/inbox`, with session-dismissible warning banner (admin header / staff email pages) — verified by `module-15c-digest-and-banner.spec.ts`.
- [x] On-demand attachment reading (PDF/PNG/JPEG, max 3, max 5 MB, sensitive/financial skip, `ai_attachment_meta`, text-only fallback) — verified by `module15c-corrections-attachments.test.ts`.
- [x] Lint (0 warnings), typecheck, Vitest (54/54), build, and Playwright (17/18 on full run + 1/1 on re-run after fixing `daily-digest-view.tsx` and the spec) green.
- [x] All files <=300 lines, functions <50 lines (enforced by ESLint).

## 5. Skills Used
- `ui-ux-pro-max` (`python .agents/skills/ui-ux-pro-max/scripts/search.py "alert banner status notification" --domain ux`) for the warning banner and status feedback patterns.

## 6. Differences from SPEC and Decisions Taken
- Reused the existing `sync_runs` table (`status = 'completed'`, `error` column) rather than adding a new job-runs table.
- Added a pure `parseAttachmentsList` helper inside `src/features/emails/ai/attachment-reader.ts` so server-only AI modules do not transitively import `next/navigation` during Vitest Node runs.
- In `module15-hardening.test.ts`, kept `recordEmailAiCorrection` strict in production code and added a no-op `insert` method to the test's mock `admin` client.
- In `sql-audit-regression.test.ts`, stripped wrapped `(select public.is_admin())`, `(select public.is_active_staff())`, and `(select auth.uid())` before scanning for unwrapped calls to avoid a regex lookbehind false positive on `public.`.

## 7. Problems, Known Limits & Open Questions
- `tests/e2e/module-15c-digest-and-banner.spec.ts` was re-run individually after fixing the `emails.aiCategories` key and inline dismiss selector; the other 17 specs had already passed in the immediately preceding full run.
- OpenRouter free model (`z-ai/glm-5.3:free`) emits a harmless AI SDK compatibility warning for `maxOutputTokens` in server logs when invoked.
- Kept demo student `Nour Demo IA [qa]` (`14e12757-e607-42c9-bdc5-2a7029e9a196`) remains in the dev DB as requested until you ask to remove it.

## 8. Manual Steps Required
- None for Module 15C beyond the existing optional `.env.local` keys (`INBOX_EMAIL`, `INBOX_APP_PASSWORD`, `ANTHROPIC_API_KEY`, `CRON_SECRET`).

## 9. How to Test It Yourself
1. Open `/fr/digest` (or `/ar/digest` for RTL) to view grouped email items, toggle "Afficher le texte original", and apply date/student/category/urgent filters.
2. Open `/fr/emails/to-check`, click **Ignorer** on an item, enter a reason, and click **Confirmer** — a sanitized row is written to `email_ai_corrections`.
3. Check the `"Dernière exécution réussie"` line on `/fr/emails/to-check`, `/fr/digest`, and `/fr/config/inbox`.
4. Insert a temporary failed row into `sync_runs` (with `status = 'failed'`, `error = 'Test'`) and reload `/fr/dashboard` as admin to see the dismissible warning banner in the header.

## 10. Review Fixes
Applied the Module 15C review fixes for attachment safety and corrections privacy:
1. **Filename normalization & extended blocklist** (`src/features/emails/ai/attachment-reader.ts`):
   - Added `normalizeAttachmentFilename()` to lowercase, strip accents, split camelCase (`BankStatement` -> `bank statement`), and treat `_`, `-`, `.`, spaces, and digits as separators before checking rules.
   - Extended `BLOCKED_FILENAME_RE` with `bancaire`, `statement`, `quittance`, `rib`, `cin`, `carte identite`, `id card`, `identity`, `attestation de virement`, `transfer`, `swift`, `salary`, `salaire`, and `fiche de paie`.
2. **Allowlist approach (default deny)**:
   - Added `isDecisionAttachmentFilename()` matching decision/admission keywords (`admission`, `acceptance`, `accept`, `decision`, `lettre`, `letter`, `offer`, `offre`, `convocation`, `interview`, `entretien`, `visa`, `refus`, `refusal`, `rejection`, `result`, `resultat`, `enrollment`, `inscription`, `pre inscription`, `scholarship`, `bourse`).
   - Everything not matching the allowlist (including unnamed images like `IMG_1234.jpg` or generic `doc.pdf`) is skipped with reason `"not_decision_document"`.
3. **Removed fake raw-bytes content check**:
   - Removed the `TextDecoder` raw-bytes snippet check from `readAllowedEmailAttachments()` so compressed PDFs never produce false confidence.
4. **Only when it matters**:
   - Added `stripQuotedEmailText()` to remove quoted reply lines/headers before evaluating body length.
   - Raised `SHORT_BODY_THRESHOLD` to `400` characters and extended `MENTIONS_ATTACHMENT_RE` (including accented `atașat` normalized via `stripAccents`, `en pièce jointe`, `attached`, `allegato`, `adjunto`, `anexo`, `anhang`). Otherwise all attachments are skipped with `"body_sufficient"`.
5. **Corrections privacy** (`src/features/emails/ai/corrections.ts`):
   - Extended `sanitizeCorrectionText()` with optional `{ studentNames, contactNames }` redaction (unicode-safe word boundaries, longest-first) replacing student Latin/Arabic names with `[student]` and university contact person names with `[contact]`.
   - Added `loadRedactionNames()` inside `recordEmailAiCorrection()` so every recorded correction automatically scrubs student and university contact names (keeping `actions.ts` under the 250-line ESLint soft limit).
6. **Tests** (`tests/unit/module15c-corrections-attachments.test.ts`):
   - Added tests covering all 15 blocked filenames (`Passport_scan.jpg`, `facture_2026.pdf`, `releve_bancaire.pdf`, `BankStatement.pdf`, `RIB.pdf`, `CIN_recto.jpg`, `carte-identite.png`, etc.), default-deny allowlist (`IMG_1234.jpg`, `doc.pdf`), removal of the fake raw-bytes check, quoted-text stripping + 400-char threshold + `atașat` mention, and `[student]` / `[contact]` name redaction.

### Review Fix Verification (Real Results)
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings)
- `npm run typecheck`: **passed** (0 errors)
- `npm run build`: **passed** (102/102 routes)
- `npm run test` (`vitest run`): **passed** (54/54 files, 147/147 tests, 267.99s)
- `npm run test:e2e` (sequential, `workers: 1`): **passed** (18/18 tests, 6.7m)
