# Module 16B Report — Statistics Tools

## 1. Summary
Added structured refusal-reason extraction to the email classifier and four SQL-backed, caller-RLS (`security invoker`) read-only statistics tools registered in `ASSISTANT_TOOL_REGISTRY` (`agency_stats`, `student_history`, `similar_cases`, `refusal_patterns`). Every tool includes `n` and `too_small` (`n < 5`), keeps outputs compact, excludes restricted emails and sensitive documents (Rule 22), and omits student names from `similar_cases`. Extracted `src/features/emails/ai/classify-persist.ts` to keep `classify-job.ts` under the 250-line ESLint soft limit.

## 2. Files Created, Changed or Deleted, and Migrations Added
**Migration added (pushed to `qefnicuuhtnakbuiujuq`):**
- `supabase/migrations/20261224200000_module16b_statistics_tools.sql`

**Created:**
- `src/features/assistant/tools/stats-tools.ts`
- `src/features/emails/ai/classify-persist.ts`
- `tests/rls/module16b-statistics-tools.test.ts`
- `tests/unit/module16b-refusal-classifier.test.ts`
- `docs/reports/module-16b.md`

**Modified:**
- `src/features/emails/ai/schemas.ts` (`REFUSAL_REASON_CATEGORIES`, optional nullable `refusalReasonCategory` and `refusalReason` on `emailClassificationSchema`)
- `src/features/emails/ai/classifier.ts` (strict refusal-reason instructions: `null` when unstated, never invented)
- `src/features/emails/ai/classify-job.ts` (delegates persistence & refusal-reason sync to `classify-persist.ts`)
- `src/features/assistant/tools/registry.ts` (registers all 4 new tools; 14 total)
- `tests/unit/module16-notes-builder.test.ts` (updates registry assertion from 10 to 14 tools)
- `tests/rls/module16-review-fixes.test.ts` (runs all 14 tools cleanly as an employee)

## 3. Commands Run (Real Results)
- `npx supabase db push --remote --yes`: **passed** (`20261224200000_module16b_statistics_tools.sql` applied).
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors).
- `npm run test` (`vitest run`): **passed** — **62/62 test files, 167/167 tests** (220.20s), including `module16b-statistics-tools.test.ts` (2/2), `module16b-refusal-classifier.test.ts` (2/2), `module16-review-fixes.test.ts` (2/2), and `sql-audit-regression.test.ts` (1/1).
- `npm run build` (`next build`): **passed** (105/105 routes).
- `npm run test:e2e` (`playwright test`, sequential `workers: 1`): **passed** — **21/21 specs passed in one run** (9.5m).

## 4. "Done when" Checklist
- [x] **B1**: Refusal classifier extracts `refusalReasonCategory` (`grades | missing_documents | language_level | deadline_missed | quota | other`) and short `refusalReason`, strictly `null` when unstated; persisted on `emails` and synced to `applications` on auto-applied refusal updates (partial indexes added).
- [x] **B2**: `agency_stats` SQL RPC (`security invoker`, `authenticated` only) groups by `university | country | field | level | month | employee` with `country, field, level, from, to, status` filters, returning `applications, accepted, refused, pending, withdrawn, acceptance_rate, avg_days_to_decision, n, too_small`.
- [x] **B3**: `student_history(student_id)` returns applications (with refusal reasons), non-sensitive documents (`is_sensitive = false`), and `language_certificate` entries with CEFR level detected from notes.
- [x] **B4**: `similar_cases(student_id)` returns peer outcomes for the same country, level, and study field with **zero names or personal identifiers**, plus `summary`, `n`, and `too_small`.
- [x] **B5**: `refusal_patterns(filters)` returns refusal reason counts overall, per university, and per country, explicitly counting unstated reasons (`unstated_count`) and excluding restricted emails.
- [x] **B6**: Every result includes `n` and `too_small` (`n < 5`), compact JSON output, Rule 22 exclusions, and all 4 tools registered in `ASSISTANT_TOOL_REGISTRY`.
- [x] **B7**: Live fixture tests verify exact counts, acceptance rate (`0.5`), `too_small` flag, `null`/unstated refusal handling, sensitive-doc and restricted-email exclusion, anonymization, and disabled-employee denial.
- [x] Lint (0 warnings), typecheck, Vitest (62/62), build (105/105), and Playwright (21/21 sequential) all green; all files under 250 lines (soft limit).
- [ ] **NOT DONE**: Regenerating `src/lib/supabase/database.types.ts` via `npm run db:types` — Supabase Management API still returns HTTP `403`. `database.types.ts` was left untouched; new RPCs use `src/lib/supabase/rpc.ts` (`callUntypedRpc`).

## 5. Skills Used
- No UI changes in Module 16B (backend migration, classifier schema/prompt, and read-only assistant tools only).

## 6. Differences from SPEC and Decisions Taken
- Added `refusal_reason_category` and `refusal_reason` on both `public.emails` and `public.applications` (coalescing `applications` first, then latest linked non-restricted refusal email) so refusal reasons remain queryable even when staff review a refusal manually or an email links after status change.
- Detected `detected_level` in `student_history.language_certificates` from the document's `note` using `\m([ABC][12])\M` because `student_documents` has no dedicated CEFR column.
- Extracted `src/features/emails/ai/classify-persist.ts` so `classify-job.ts` stays under the 250-line ESLint soft limit.
- Did not hand-edit `src/lib/supabase/database.types.ts` while Management API `gen types` returns HTTP `403`.

## 7. Problems, Known Limits & Open Questions
- `npm run db:types` returns HTTP `403` from Supabase Management API until CLI token privileges are refreshed.
- `assistant_agency_stats`, `assistant_student_history`, `assistant_similar_cases`, and `assistant_refusal_patterns` have not yet been wired into a chat UI (next module).
- During E2E, `first-login-password.spec.ts` logged the expected `same_password` rejection check from its negative test case; all 21/21 specs passed.

## 8. Manual Steps Required
- Refresh Supabase CLI access token privileges if needed and run `npm run db:types` once HTTP `403` is resolved.

## 9. How to Test It Yourself
1. Run `npx vitest run tests/rls/module16b-statistics-tools.test.ts tests/unit/module16b-refusal-classifier.test.ts`.
2. Verify the 4 SQL functions directly as an authenticated staff user: `assistant_agency_stats`, `assistant_student_history`, `assistant_similar_cases`, `assistant_refusal_patterns`.
3. Verify `ASSISTANT_TOOL_REGISTRY` lists all 14 tools in `src/features/assistant/tools/registry.ts`.

## 10. Review Fixes 2 (Part A)
Applied in commit `"fix: module 16b review"` with migration `supabase/migrations/20261224210000_module16b_review_fixes.sql` (pushed to `qefnicuuhtnakbuiujuq`).

### Changes
- **A1 (Reference/passport match must not contradict name)**: `match-scoring.ts` now flags `nameConflict` whenever a candidate matched by `same_passport` or `same_reference` contradicts an extracted student name (Latin or Arabic, `>= 2` tokens), caps its score at `0.85`, and `pickAutoLinkCandidate` returns `null` when any conflict exists. Emails with no extracted name + unique reference still auto-link.
- **A2 (Multi-word names, bidirectional)**: `match-scoring.ts` (`wordSubsetMatch`) and SQL `public.match_students_by_name` now compare unique `>= 2`-char word sets bidirectionally (all words of the shorter name in the longer name, minimum 2 words) for both Latin and Arabic. Name matches remain candidates only.
- **A3 (Statistics `decided` & `rate_too_small`)**: Updated `public.assistant_agency_stats` (total and groups) and `public.assistant_similar_cases` (summary) to include `decided = accepted + refused` and `rate_too_small = (decided < 5)`. When a `status` filter is passed to `assistant_agency_stats`, `acceptance_rate` is `null`.
- **A4 (Notes builder failure safety & retry)**:
  - Added `student_notes.last_failed_activity_at` and `service_role`-only `public.record_student_notes_failure(...)` so failures update only `build_attempts`, `last_error`, and `last_failed_activity_at` (never overwriting `items`).
  - Retry counter resets only when `newestActivityAt` is strictly newer than both `last_email_activity_at`/`last_built_at` and `last_failed_activity_at`.
  - Added `retryPendingNotesBuilds` (called from `/api/jobs/sync`, capped at 5 students per run) to retry failed/budget-paused builds.
  - Updated the 40-item cap in both `mergeNotesPreservingHuman` and SQL `save_student_notes_ai_merge` to cap **AI items only**, never cutting human items.
- **A5 (Refusal reason sync on staff confirmation)**: Exported `syncRefusalReasonToApplications` (now throwing on DB errors) from `classify-persist.ts` and called it from `acceptEmailToCheckAction` (`emails/ai/actions.ts`) when staff confirm a refusal email or `refused` status change.
- **A6 (`db:types` restored & typed RPCs)**: Confirmed `npx supabase projects list` sees **GTS SOLUTION (`qefnicuuhtnakbuiujuq`)**. Added safe temp-file script `scripts/gen-db-types.mjs` (`package.json` `db:types` now replaces `database.types.ts` only on success), regenerated `src/lib/supabase/database.types.ts` (91,866 bytes), and replaced all `callUntypedRpc` usages in `src/` with typed `.rpc()` calls.

### Verification Results (Part A)
- `npx supabase db push --remote --yes`: **passed** (`20261224210000_module16b_review_fixes.sql`).
- `npm run db:types`: **passed** (91,866 bytes).
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings).
- `npm run typecheck`: **passed** (0 errors).
- `npx vitest run tests/rls/module16b-review-fixes.test.ts`: **passed** (3/3 live tests).
- Targeted Part A suite (`module16-notes-builder`, `module15e-matching-importance`, `sql-audit-regression`, `module16-review-fixes`, `module16b-statistics-tools`): **passed** prior to final 1-line `notes-builder.ts` cleanup. Full Vitest & Playwright suites will also run at the end of Part B.
- `npm run build`: **passed** (105/105 routes).

