# Module 15E Report — AI Student Matching for Unmatched Emails & Importance Score

## 1. Summary
Module 15E enables the AI to identify the student for unmatched non-restricted emails from any organisation (universities, consulates, Almaviva, VFS, TLS, Campus France, scholarship bodies, etc.) and adds a 1–5 importance score across classification, notifications, and email views:
- **Migration & DB schema**: Applied `20261220190000_module15e_ai_matching_importance.sql` adding `importance` (1–5 check), `importance_reason`, `ai_match_status`, `ai_match_attempts`, `ai_match_candidates`, and `ai_match_error` to `public.emails` with partial indexes; extended `email_ai_changes_entity_check` to include `'emails'`; extended `public.undo_email_ai_change(uuid)` to undo AI student links (`student_id = null`, `application_id = null`, `matched_by = null`, `ai_match_status = 'candidates'`) with `"Changed since AI update"` safety.
- **Unmatched email AI matching** (`src/features/emails/ai/match-scoring.ts` & `src/features/emails/ai/match-job.ts`):
  - One `AI_FAST_MODEL` call extracts student identifiers only (`fullNameLatin`, `fullNameArabic`, `dateOfBirth`, `passportNumber`, `referenceNumbers[]`, `appointmentNumber`, `universityName`, `programName`, `nationality`) under `<untrusted_email>` wrapping.
  - Server-side scoring compares SHA-256 normalized passport hash (`0.98`, sure), application/reference numbers (`0.95`, sure), normalized Latin/Arabic name + matching university application (`0.78`, likely), and name only (`0.45`, weak). Raw passport numbers from the DB are never sent back to the AI.
  - Auto-links ONLY when a single unique sure candidate (`score >= 0.9`) exists (`matched_by = 'ai'`), records `email_ai_changes` (`entity = 'emails'`, `field = 'student_id'`) + `activity_log`, and runs `classifyPendingMatchedEmails` right away.
  - Otherwise keeps the email in Unmatched with the top 3 candidates and reason codes. Two students sharing the same name without a sure ID never auto-link.
  - Hooked `matchPendingUnmatchedEmails()` into `/api/jobs/sync` before classification; respects budget pause and `AI_MAX_ATTEMPTS` retry cap.
- **Importance score (1–5)**:
  - Added optional `importance` (1–5) and `importanceReason` to `emailClassificationSchema` and classifier system prompt.
  - Persists both columns on `emails`; skips notifications for `importance === 1` marketing/noise emails (`info`/`other`); marks `isImportant: true` and prefixes `[importance/5]` when `importance >= 4`; sorts `importance >= 4` first in `/digest` student groups.
- **UI (FR/EN/AR + RTL + light/dark)**:
  - Added `ImportanceBadge` (`src/features/emails/components/importance-badge.tsx`) and rendered it on the student Emails tab, `/emails/to-check`, and `/digest`.
  - Added `AiMatchCandidatesPanel` (`src/features/emails/components/ai-match-candidates.tsx`) on the admin Unmatched tab with translated reasons and one-click `"Link to this student"`.
  - Added `"Linked by AI"` badge (`matchedBy === "ai"`) on the student email card; Undo works directly through the existing `email_ai_changes` Undo button.

## 2. Files Created, Changed or Deleted, and Migrations Added
**Migration (applied to remote dev DB `qefnicuuhtnakbuiujuq`, types regenerated):**
- `supabase/migrations/20261220190000_module15e_ai_matching_importance.sql`

**Created:**
- `src/features/emails/ai/match-scoring.ts`
- `src/features/emails/ai/match-job.ts`
- `src/features/emails/components/importance-badge.tsx`
- `src/features/emails/components/ai-match-candidates.tsx`
- `tests/unit/module15e-matching-importance.test.ts`
- `tests/rls/module15e-ai-match-undo.test.ts`
- `tests/e2e/module-15e-unmatched-and-importance.spec.ts`

**Modified:**
- `src/lib/supabase/database.types.ts` (regenerated via `npm run db:types`)
- `src/app/api/jobs/sync/route.ts` (runs `matchPendingUnmatchedEmails()` before classification)
- `src/features/emails/ai/schemas.ts` (`importance`, `importanceReason`, `AI_MATCH_AUTO_LINK_THRESHOLD`, `studentIdentifierExtractionSchema`)
- `src/features/emails/ai/classifier.ts` (importance scoring prompt guidance)
- `src/features/emails/ai/classify-job.ts` (persists `importance` and `importance_reason`)
- `src/features/emails/ai/classify-helpers.ts` (skips noise notifications for `importance === 1`; marks `isImportant` & `[N/5]` for `importance >= 4`)
- `src/features/emails/types.ts` (`EmailAiMatchCandidateClient`, `"emails"` entity, `importance`, `importanceReason`, `aiMatchStatus`, `aiMatchCandidates`)
- `src/features/emails/queries.ts`, `src/features/emails/queries-to-check.ts`, `src/features/emails/digest-queries.ts` (select, map, and sort by importance)
- `src/features/emails/components/admin-emails-view.tsx` (`AiMatchCandidatesPanel`, `SkippedAttachmentsBadge`)
- `src/features/emails/components/student-email-row-card.tsx`, `src/features/emails/components/email-to-check-card.tsx`, `src/features/emails/components/daily-digest-view.tsx` (`ImportanceBadge`, `"Linked by AI"` badge)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (`emails.importance`, `emails.aiMatch`)

## 3. Commands Run (Real Results)
- `npx supabase db push --remote --yes && npm run db:types`: **passed**
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings)
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors)
- `npm run build` (`next build`): **passed** (102/102 routes)
- `npm run test` (`vitest run`): **passed** (57/57 files, 154/154 tests, 236.11s)
- `npm run test:e2e` (sequential, `workers: 1`):
  - Full run: **17/20 passed** (11.7m), including `module-15e-unmatched-and-importance.spec.ts` (7.9s). Three specs hit transient remote Supabase statement/load timeouts (`ai-usage-and-budget`, `documents-checklist`, `emails-sync-and-inbox`).
  - Immediate re-run of those 3 specs: **3/3 passed** (1.9m) — **20/20 total verified green**.

## 4. "Done when" Checklist
- [x] Unmatched email AI identifier extraction + server-side passport hash / reference / fuzzy name+university matching — verified by `module15e-matching-importance.test.ts`.
- [x] Two students with the same name never auto-link (candidates only) — verified by `module15e-matching-importance.test.ts`.
- [x] Importance 1–5 stored and displayed with semantic badge across Emails tab, `/emails/to-check`, `/digest`, and notifications; marketing importance 1 sends no notification — verified by `module15e-matching-importance.test.ts` and `module-15e-unmatched-and-importance.spec.ts`.
- [x] Live RLS: employee cannot see unmatched emails or AI candidates; Undo of AI link returns email to Unmatched — verified by `module15e-ai-match-undo.test.ts`.
- [x] E2E: unmatched email shows AI candidate with reason, one-click link assigns student, importance badge renders on student Emails tab — verified by `module-15e-unmatched-and-importance.spec.ts`.
- [x] Lint (0 warnings), typecheck, Vitest (57/57), build, and Playwright (20/20) all green.

## 5. Skills Used
- `ui-ux-pro-max` (`python .agents/skills/ui-ux-pro-max/scripts/search.py "priority badge importance score list sorting" --domain ux`) for single-line badge labels and accessible contextual status updates.

## 6. Differences from SPEC and Decisions Taken
- Kept `importance` and `importanceReason` `.optional()` on `emailClassificationSchema` (defaulting to `3` / `null` when persisted) for full backward compatibility with existing Module 15/15B unit test fixtures.
- Kept `name + matching university/application` at `likely` (`0.78`) so only exact passport (`0.98`) or exact reference (`0.95`) auto-links without human confirmation, strictly following the `score >= 0.9` sure threshold.

## 7. Problems, Known Limits & Open Questions
- Three existing E2E specs hit transient Supabase cloud statement timeouts on the first full run and passed immediately (3/3 in 1.9m) on re-run.

## 8. Manual Steps Required
- None.

## 9. How to Test It Yourself
1. Open `/fr/emails?tab=unmatched` as admin for any unmatched email with `ai_match_candidates` to see suggested students, reasons, and the one-click **Lier à cet étudiant** button.
2. Open a student's Emails tab, `/fr/emails/to-check`, or `/fr/digest` to inspect the **Importance X/5** badge (sorted with importance >= 4 first in the digest).
3. Run `npx vitest run tests/unit/module15e-matching-importance.test.ts tests/rls/module15e-ai-match-undo.test.ts`.
