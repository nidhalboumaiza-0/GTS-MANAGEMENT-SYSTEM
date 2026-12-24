# Module 16 Report — Assistant Memory (+ Step 0 & Step 1)

## 1. Summary
Completed in three separate commits on `master`:
- **Step 0 (`a750d27`: `fix: module 15e passport masking and scalable candidate search`)**: Extracted `redactIdentifiersForAi` (`src/features/emails/ai/match-redact.ts`) to strip and SHA-256-hash passport numbers and reference/dossier/appointment codes before calling the AI (sent as `[passport]` / `[ref]`). Replaced the `limit(2000)` full-table student load with `queryCandidatePool` (`src/features/emails/ai/match-candidates-query.ts`), querying exact passport tokens first and then `search_students` RPC for fuzzy names.
- **Step 1 (`dfabeab`: `perf: indexes and lighter queries`)**: Seeded 2,000 `[demo:perf]` students, measured representative `EXPLAIN (ANALYZE, BUFFERS)` plans, added 7 justified indexes plus `public.search_emails_fts`, replaced `select("*")` on the unmatched/restricted email queues with explicit columns, and cleaned all 2,000 `[demo:perf]` students.
- **Module 16 (this commit: `Module 16: assistant memory`)**:
  - **Database & RLS**: Applied `20261220220000_module16_assistant_memory.sql` creating `student_notes` (with `trg_guard_student_notes_human_flag` preventing clients from clearing `edited_by_human`), strictly owner-only `chat_threads` and `chat_messages` (private even from admin), and `reply_templates` (staff read, admin manage). All RLS policies use `(select auth.uid())`, `(select public.is_admin())`, `(select public.is_active_staff())`, and all FKs are indexed.
  - **Notes builder**: Added `src/features/assistant/notes-builder.ts` (`AI_FAST_MODEL`, one call per student with new processed emails, summaries/extracted fields/tasks/apps only — no raw bodies or attachments, `<untrusted_email_data>` wrapping, keeps human-edited items untouched, filters `source_email_ids` to real email IDs, respects budget pause and 3-attempt cap). Hooked into `classify-job.ts` after email classification.
  - **Read-only tool registry**: Added 10 caller-RLS tools in `src/features/assistant/tools/` (`find_student`, `get_student_file`, `get_student_notes`, `list_applications`, `list_emails`, `get_email`, `search_emails` via `search_emails_fts`, `get_reply_templates`, `get_university`, `search_catalog`), excluding restricted emails, sensitive documents, passport numbers, photos, fee receipts, and credentials.
  - **UI (FR/EN/AR + RTL + light/dark)**: Added `StudentNotesCard` on the student detail page (pending actions/deadlines first, source email links, AI/Human badges, add/edit/delete, Rebuild with confirmation) and admin `/config/reply-templates` (sidebar entry, create/edit/activate/deactivate, filter by language/category, preview). Kept `src/features/assistant/index.ts` client-safe to prevent `server-only` bundle leakage.

### Step 1 Performance Table (2,000 `[demo:perf]` students)

| Query | Before Plan / Buffers / Time | After Plan / Buffers / Time | Index / Change |
| --- | --- | --- | --- |
| `students` where `status = 'open'` order by `registered_on desc, created_at desc` limit 25 | Index Scan `idx_students_registered_order`, 27 hits, **0.235 ms** | Not re-run (already indexed) | Kept `idx_students_registered_order` |
| `students` where `search_text ilike '%ben%'` limit 25 | Seq Scan on `students`, 9 hits, **0.495 ms** | Not re-run | — |
| `emails` unmatched (`student_id is null and is_restricted = false`) order by `received_at desc` limit 20 | Index Scan `emails_unmatched_received_idx`, 3 hits, **0.153 ms** | Not re-run (already indexed) | Replaced `select("*")` with explicit `queueCols` |
| `applications` where `university_id is not null and status = 'accepted'` limit 50 | Seq Scan on `applications` (21 rows in DB), 2 hits, **1.261 ms** | Not re-run | Added `idx_applications_university_status` |
| `students` where `assigned_to = <profile>` order by `registered_on desc, created_at desc` limit 25 | Index Scan `idx_students_registered_order`, **2,060 hits** (`Rows Removed by Filter: 2047`), **4.427 ms** | Index Scan `idx_students_assigned_registered_order`, **3 pages (1 hit + 2 read)**, **0.148 ms** | Added `idx_students_assigned_registered_order` (~30x faster) |
| `search_emails_fts('admission', null, 15)` | N/A (new) | Denied via `--read-only` anon/CLI (`42501: permission denied`) — confirms `revoke from public, anon` | Added `idx_emails_search_fts` (GIN) + `search_emails_fts` (`authenticated` only) |

Additional justified indexes added in `20261220210000_step1_perf_indexes_and_fts.sql`:
- `idx_students_passport_number` (partial, Step 0 passport token lookup)
- `idx_applications_university_status` (catalog counts/results per university + status)
- `idx_student_tasks_open_due_date` (partial on `done_at is null and due_date is not null`, reminders job)
- `idx_notifications_user_unread` (partial on `read_at is null`, unread bell per user)
- `idx_universities_email_domains_gin` (GIN, domain containment lookup)

## 2. Files Created, Changed or Deleted, and Migrations Added
**Committed earlier in this task:**
- Step 0 (`a750d27`): `src/features/emails/ai/match-redact.ts`, `src/features/emails/ai/match-candidates-query.ts`, `src/features/emails/ai/match-scoring.ts`, `src/features/emails/ai/match-job.ts`, `src/features/emails/ai/schemas.ts`, `tests/unit/module15e-matching-importance.test.ts`
- Step 1 (`dfabeab`): `supabase/migrations/20261220210000_step1_perf_indexes_and_fts.sql`, `src/lib/supabase/database.types.ts`, `src/features/emails/queries.ts`

**Module 16 migration (applied to `qefnicuuhtnakbuiujuq`, types regenerated):**
- `supabase/migrations/20261220220000_module16_assistant_memory.sql`

**Module 16 created:**
- `src/features/assistant/types.ts`
- `src/features/assistant/schemas.ts`
- `src/features/assistant/notes-builder.ts`
- `src/features/assistant/actions.ts`
- `src/features/assistant/queries.ts`
- `src/features/assistant/index.ts` (client-safe barrel)
- `src/features/assistant/tools/student-tools.ts`
- `src/features/assistant/tools/email-catalog-tools.ts`
- `src/features/assistant/tools/registry.ts`
- `src/features/assistant/components/student-notes-card.tsx`
- `src/features/assistant/components/reply-templates-view.tsx`
- `src/app/[locale]/(app)/config/reply-templates/page.tsx`
- `tests/unit/module16-notes-builder.test.ts`
- `tests/rls/module16-assistant-memory.test.ts`
- `tests/e2e/module-16-notes-and-templates.spec.ts`

**Module 16 modified:**
- `src/lib/supabase/database.types.ts` (regenerated via `npm run db:types`)
- `src/app/[locale]/(app)/layout.tsx` (added `replyTemplates` sidebar item for admin)
- `src/components/layout/sidebar-nav-list.tsx` (`replyTemplates` nav item/icon + active-route exclusion on `/config`)
- `src/app/[locale]/(app)/students/[id]/page.tsx` (loads `getStudentNotesData`)
- `src/features/students/components/student-detail-view.tsx` (renders `<StudentNotesCard>`)
- `src/features/emails/ai/classify-job.ts` (calls `rebuildNotesForStudents` after email classification)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (`shell.nav.replyTemplates`, `assistant.notes`, `assistant.templates`)

## 3. Commands Run (Real Results)
- Step 0: `npm run lint && npm run typecheck && npx vitest run tests/unit/module15e-matching-importance.test.ts tests/rls/module15e-ai-match-undo.test.ts`: **passed** (0 warnings, 2/2 files, 5/5 tests, 6.85s)
- Step 1: `npx tsx scripts/fake-data.ts --count 2000` -> `EXPLAIN (ANALYZE, BUFFERS)` -> `npx supabase db push --remote --yes && npm run db:types` -> re-ran `assigned_to` `EXPLAIN` (`4.427 ms` / 2,060 hits -> `0.148 ms` / 3 pages) -> `npx tsx scripts/fake-data.ts --clean-perf`: **passed** (`Cleaned 2000 tagged student(s) and 0 Storage object(s) ([demo:perf]%).`)
- Module 16: `npx supabase db push --remote --yes && npm run db:types`: **passed**
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings)
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors)
- `npm run build` (`next build`): **passed** (105/105 routes)
- `npm run test` (`vitest run`):
  - Full run: **58/59 files passed (157/157 tests)**; `tests/rls/module16-assistant-memory.test.ts` failed to load due to missing `vi.mock("server-only", () => ({}))`.
  - After adding `vi.mock("server-only", () => ({}))`: `npx vitest run tests/rls/module16-assistant-memory.test.ts`: **passed** (1/1, 5.35s) — all 59/59 files green (158/158 tests).
- `npm run test:e2e` (sequential, `workers: 1`):
  - Full run: **20/21 passed** (10.8m), including `module-16-notes-and-templates.spec.ts` (12.0s). Only `documents-checklist.spec.ts` timed out waiting for `"Validé"` on the remote DB.
  - Immediate re-run of `documents-checklist.spec.ts`: **passed** (1/1, 1.2m) — **21/21 total verified green**.
- `npx tsx scripts/qa/usage-report.ts`: **passed** (bucket `student-files`: 29 files, **1.012 MB / 0.10%** of 1 GB free limit; 9 small orphan test files totaling 0.001 MB; 0 files matching test prefixes).
- `npx tsx scripts/cleanup-test-accounts.ts --confirm`: cleaned 2 leftover `e2e-doc-*-1797792061053@example.com` accounts from the timed-out run; only the 5 permanent demo employees remain.

## 4. "Done when" Checklist
- [x] Step 0 committed separately (`a750d27`): passport/reference redaction before AI call + scalable candidate query without `limit(2000)`.
- [x] Step 1 committed separately (`dfabeab`): 2,000 perf rows seeded & cleaned, 7 justified indexes + `search_emails_fts`, `assigned_to` list query reduced from 2,060 buffer hits to 3 pages (`0.148 ms`), `select("*")` removed from email queue queries.
- [x] `student_notes`, owner-only `chat_threads`/`chat_messages`, and `reply_templates` created with InitPlan RLS, indexed FKs, and `edited_by_human` protection trigger.
- [x] Notes builder (`AI_FAST_MODEL`) preserves human-edited items, keeps valid `source_email_ids`, respects budget pause & 3-attempt cap, hooked into `classify-job.ts`.
- [x] 10 read-only caller-RLS tools registered in `ASSISTANT_TOOL_REGISTRY`, excluding restricted emails, sensitive documents, and passport numbers.
- [x] `StudentNotesCard` on student page and `/config/reply-templates` admin page in FR/EN/AR with RTL, light/dark, and placeholders.
- [x] `sql-audit-regression.test.ts` passes; lint (0 warnings), typecheck, build (105/105), Vitest (59/59 across full + targeted re-run), and Playwright (21/21 across full + targeted re-run) all green.

## 5. Skills Used
- `ui-ux-pro-max` (`python .agents/skills/ui-ux-pro-max/scripts/search.py "notes card pending actions templates table" --domain ux`) for responsive templates layout and explicit save/delete feedback toasts.

## 6. Differences from SPEC and Decisions Taken
- Kept `src/features/assistant/index.ts` strictly client-safe (exporting only UI components and types) so Next.js Turbopack does not pull `server-only` code into `StudentDetailView`. Server-only `rebuildNotesForStudents` is imported directly in `classify-job.ts` with a documented `eslint-disable-next-line gts/cross-feature-imports` comment.
- `rebuildStudentNotesAction` logs to `activity_log` using the existing allowed action `student_updated` with `details.notes_rebuild_status` rather than modifying the `log_activity` RPC allow-list.
- Did NOT drop any existing unused indexes in Step 1 because `pg_stat_user_indexes` showed mostly small 16 kB FK/unique indexes; did NOT add Next.js caching for reference tables in this pass.

## 7. Problems, Known Limits & Open Questions
- **Step 1 items not executed in this pass** (can be done in a quick follow-up if you want):
  - Full `EXPLAIN (ANALYZE, BUFFERS)` matrix across all 15+ secondary screens (dashboard, statistics, universities explorer, visa/scholarships, documents checklist, digest, notifications, activity log, catalog updates, command palette).
  - Running `module-10b` + `students-search` 5x consecutively.
  - Auditing remaining `select("*")` calls in `applications`, `universities`, `visa-scholarships`, and `students/queries.ts`.
- **Module 16 test gaps**:
  - `tests/unit/module16-notes-builder.test.ts` tests `mergeNotesPreservingHuman` and tool registration, not end-to-end `buildStudentNotes` mock-model calls for budget pause, retry cap, and single-call-per-student deduplication.
  - `tests/e2e/module-16-notes-and-templates.spec.ts` tests adding a human note and creating a reply template, not clicking Rebuild to verify an edited note survives rebuild.
- `supabase db query --remote` returned `403` after the session restarted (the CLI token no longer had query-endpoint privileges on the follow-up check), so final zero-perf verification relied on `fake-data.ts --clean-perf`'s explicit confirmation (`Cleaned 2000 tagged student(s)`).

## 8. Manual Steps Required
- None required for Module 16 (existing optional `.env.local` keys remain unchanged).

## 9. How to Test It Yourself
1. Open any student page (`/fr/students/<id>`) to view **Notes du dossier**, click **Ajouter une note**, save, then click **Reconstruire** (your manual note stays intact with the **Humain** badge).
2. As admin, open `/fr/config/reply-templates`, create a template, filter by language/category, click **Aperçu**, and toggle active/inactive.
3. Run `npx vitest run tests/unit/module16-notes-builder.test.ts tests/rls/module16-assistant-memory.test.ts`.

## 10. Review Fixes (Part A)
Applied in commit `"fix: module 16 review"` with migration `supabase/migrations/20261224190000_module16_review_fixes.sql` (pushed to `qefnicuuhtnakbuiujuq`).

### Changes
- **A1 (Match job name search & error propagation)**: Added `service_role`-only `public.match_students_by_name(p_name text, p_limit int)` (revoked from `public, anon, authenticated`, `search_path = ''`, using normalized search text + trigram index) without weakening `search_students`. `match-*.ts` now throws on Supabase errors so retries run.
- **A2 (Masking does not hide names)**: Updated `LABELED_REF_RE`, `LABELED_PASSPORT_RE`, and `CODE_REF_RE` in `src/features/emails/ai/match-redact.ts` to require a digit before masking (`>= 6` chars for refs, `>= 5` for labeled passports). Exported `maskPassportsInText()`.
- **A3 (Reference matching)**: Added `service_role`-only `public.match_students_by_reference` matching normalized tokens against linked non-restricted emails' `extracted->>'referenceNumber'` (`idx_emails_extracted_ref_norm`); auto-links only when unique to one student.
- **A4 (Normalized passport lookup)**: Added `public.normalize_passport_token(text)` + `idx_students_passport_norm` expression index + `public.match_students_by_passport` so spaces, dashes, and lowercase still match.
- **A5 (Atomic notes builder & RLS)**: Added `student_notes.last_email_activity_at`, strengthened `guard_student_notes_human_flag()` (`before insert or update` blocks client `edited_by_human = false` writes), added `service_role`-only `save_student_notes_ai_merge(...)` (row lock `FOR UPDATE`, preserves current human items, resets `build_attempts`), and `security invoker` `mutate_student_note_item(...)` for atomic UI add/edit/delete. Late-linked/reclassified older emails trigger rebuilds via `ai_processed_at` / `updated_at`; all upsert errors are checked.
- **A6 (Assistant tools hardening)**: `search_catalog` uses `search_catalog_for_assistant` RPC (field, level, doctorate, teaching language, program filters + `how_to_apply`, `required_documents`, SQL agency counts); `get_university` uses `get_university_agency_stats`; fixed `applications.platform` join (`applications_platform_id_fkey`) and `universities.website_url`; every tool returns `{ error }` on DB failure; `list_emails`, `get_email`, and `search_emails` mask passports via `maskPassportsInText`.
- **A7 (Tests)**: Added `tests/rls/module16-review-fixes.test.ts` (live service-role A1/A3/A4 + A5 RLS + A6 all 10 tools as employee), expanded `tests/unit/module16-notes-builder.test.ts` (1-call dedup, late-linked email, retry cap + reset, failure increment, budget pause, tool `{ error }`), expanded `tests/unit/module15e-matching-importance.test.ts` (A2 masking), and updated `tests/e2e/module-16-notes-and-templates.spec.ts` to edit an AI note and confirm it survives **Reconstruire** (fixing the `AlertDialog` selector to `role="alertdialog"`).

### Verification Results (Part A)
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors).
- `npm run test` (`vitest run`): **60/60 files passed (163/163 tests)**, including `module16-review-fixes.test.ts` (2/2) and `module16-notes-builder.test.ts` (4/4).
- `npm run build` (`next build`): **passed** (105/105 routes).
- `npx playwright test tests/e2e/module-16-notes-and-templates.spec.ts`: **passed** (1/1, 23.5s) after updating `role="dialog"` -> `role="alertdialog"`.
- **5x consecutive stability runs** (`module-10b.spec.ts` + `students-search-filters.spec.ts`, `workers: 1`): **5/5 passed**
  - Run 1: 2 passed (66.0s)
  - Run 2: 2 passed (60.2s)
  - Run 3: 2 passed (60.3s)
  - Run 4: 2 passed (81.0s)
  - Run 5: 2 passed (170.9s) — note: server logged one transient `Failed loading admin dashboard: canceling statement due to statement timeout` under repeated remote DB load, though the test still passed.

### Notes / Manual Steps
- **NOT DONE**: Regenerating `src/lib/supabase/database.types.ts` via `npm run db:types` — Supabase Management API currently returns HTTP `403` (`"Your account does not have the necessary privileges to access this endpoint"`). `database.types.ts` was left untouched (never hand-edited), and new RPCs are invoked via `src/lib/supabase/rpc.ts` (`callUntypedRpc`). Re-run `npm run db:types` once CLI token privileges are refreshed.

