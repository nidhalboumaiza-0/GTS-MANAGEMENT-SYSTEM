# Module 3 Report: Database and Security (Phase 1)

## 1. Summary
Created the Phase 1 PostgreSQL schema, indexes, security helpers, Row Level Security (RLS) policies, business-rule triggers, audit logging, private Storage bucket `student-files` with path-enforced policies, and idempotent configuration seed (`supabase/seed.sql`). Applied all 5 migrations and the seed to the development Supabase project `qefnicuuhtnakbuiujuq`, regenerated `src/lib/supabase/database.types.ts`, and verified all security and trigger rules via automated integration tests (`tests/rls/database-security.test.ts`). No Phase 2 tables were created.

## 2. Files created, changed, or deleted, and migrations added
### Migrations added (`supabase/migrations/`)
1. `20261217210000_extensions_and_enums.sql`: Enabled `unaccent` and `pg_trgm` in `extensions`; created enums `staff_role`, `student_file_status`, `document_status`, `document_file_kind`; created `set_updated_at()` and `normalize_search_text()` (case, accents, Arabic alef forms, `ى`/`ي`, `ة`/`ه`, diacritics, tatweel).
2. `20261217210100_tables_and_indexes.sql`: Created all 10 Phase 1 tables (`profiles`, `countries`, `levels`, `document_types`, `requirements`, `app_settings`, `students`, `student_documents`, `document_files`, `activity_log`) with foreign keys, constraints (`rejected_requires_reason`, 10 MB file size, allowed MIME types), `students.registered_on` defaulting to `(now() at time zone 'Africa/Tunis')::date`, B-tree indexes (`country_id`, `level_id`, `assigned_to`, `registered_on`, `status`, etc.), GIN `pg_trgm` index on `students.search_text`, and `updated_at` triggers.
3. `20261217210200_security_helpers_and_rls.sql`: Created `is_active_staff()`, `is_admin()`, and `can_edit_student(uuid)` (`SECURITY DEFINER`, `SET search_path = ''`); enabled RLS and created policies on all 10 tables.
4. `20261217210300_triggers_and_business_rules.sql`: Added employee-update column guards (`profiles`, `students`), `search_text` normalization trigger, checklist creation and country/level rebuild triggers (Rule 9), requirement sync to `open` files only (Rule 8), document status state-machine trigger (Rule 6), automatic `open`/`completed` status trigger (Rule 7), and non-sensitive `activity_log` triggers.
5. `20261217210400_storage_student_files.sql`: Created private bucket `student-files` (10 MB max, `application/pdf`, `image/jpeg`, `image/png`), path validator `is_valid_student_file_path`, and `storage.objects` policies.

### Created / Changed / Deleted
- Updated `supabase/seed.sql` with idempotent seed for 5 countries (`fr`, `es`, `it`, `ro`, `ch`), 2 levels (`licence`, `master`), 4 document types (`baccalaureate`, `id_card`, `passport`, `licence_diploma`), requirements matrix (Master includes `licence_diploma` with `needs_translation = true`), and default `app_settings`.
- Regenerated `src/lib/supabase/database.types.ts` via `npm run db:types`.
- Created `tests/rls/database-security.test.ts` (and removed `supabase/migrations/.gitkeep`, `tests/rls/.gitkeep`).
- Created `docs/reports/module-03.md`.

### RLS Policies per Table
- **`profiles`**:
  - `profiles_select_active_staff` (`SELECT`): `is_active_staff()`
  - `profiles_insert_admin` (`INSERT`): `is_admin()`
  - `profiles_update_admin_or_self` (`UPDATE`): `is_admin() OR (id = auth.uid() AND is_active_staff())` (trigger `guard_profile_update` blocks non-admins from modifying `role` or `is_active`)
  - `profiles_delete_admin` (`DELETE`): `is_admin()`
- **`countries`**, **`levels`**, **`document_types`**, **`requirements`**, **`app_settings`**:
  - `*_select_active_staff` (`SELECT`): `is_active_staff()`
  - `*_insert_admin` (`INSERT`): `is_admin()`
  - `*_update_admin` (`UPDATE`): `is_admin()`
  - `*_delete_admin` (`DELETE`): `is_admin()`
- **`students`**:
  - `students_select_active_staff` (`SELECT`): `is_active_staff()`
  - `students_insert_staff` (`INSERT`): `is_admin() OR (is_active_staff() AND created_by = auth.uid() AND assigned_to = auth.uid() AND status = 'open')`
  - `students_update_authorized` (`UPDATE`): `can_edit_student(id)` (trigger `before_student_write` blocks non-admins from modifying `registered_on`, `assigned_to`, `created_by`, or direct `status` outside checklist triggers)
  - `students_delete_admin` (`DELETE`): `is_admin()`
- **`student_documents`**:
  - `student_documents_select_active_staff` (`SELECT`): `is_active_staff()`
  - `student_documents_insert_authorized` (`INSERT`): `can_edit_student(student_id)`
  - `student_documents_update_authorized` (`UPDATE`): `can_edit_student(student_id)`
  - `student_documents_delete_admin` (`DELETE`): `is_admin()`
- **`document_files`**:
  - `document_files_select_active_staff` (`SELECT`): `is_active_staff()`
  - `document_files_insert_authorized` (`INSERT`): `can_edit_student(student_id) AND (is_admin() OR uploaded_by = auth.uid())`
  - `document_files_update_authorized` (`UPDATE`): `can_edit_student(student_id)`
  - `document_files_delete_authorized` (`DELETE`): `can_edit_student(student_id)`
- **`activity_log`**:
  - `activity_log_select_admin` (`SELECT`): `is_admin()`
  - `activity_log_insert_active_staff` (`INSERT`): `is_admin() OR (is_active_staff() AND actor_id = auth.uid())` (append-only; no `UPDATE`/`DELETE` policies)
- **`storage.objects` (`student-files` bucket)**:
  - `student_files_select_active_staff` (`SELECT`): `bucket_id = 'student-files' AND is_active_staff() AND is_valid_student_file_path(name)`
  - `student_files_insert_authorized` (`INSERT`): `bucket_id = 'student-files' AND is_valid_student_file_path(name) AND can_edit_student(folder[1]) AND exists matching student_document(folder[2], folder[1])`
  - `student_files_update_authorized` (`UPDATE`): same `can_edit_student` + valid path + matching `student_document`
  - `student_files_delete_authorized` (`DELETE`): `bucket_id = 'student-files' AND is_valid_student_file_path(name) AND can_edit_student(folder[1])`

## 3. Commands run and results
- `npx --no-install supabase db push --remote --include-seed --dry-run --password $env:SUPABASE_DB_PASSWORD --yes --agent yes`: **passed** (exit code `0`; listed all 5 migrations and `supabase/seed.sql`).
- `npx --no-install supabase db push --remote --include-seed --password $env:SUPABASE_DB_PASSWORD --yes --agent yes`: **passed** (exit code `0`; applied all 5 migrations and `supabase/seed.sql` to `qefnicuuhtnakbuiujuq`).
- `npm run db:types`: **passed** (exit code `0`; regenerated `src/lib/supabase/database.types.ts`).
- `npm run lint` (`eslint`): **passed** (exit code `0`).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (exit code `0`).
- `npm run test` (`vitest run`): **passed** (exit code `0`; `3` test files, `11` tests passed — including all `7` live RLS/trigger/Storage tests in `tests/rls/database-security.test.ts`).
- `npm run build` (`next build`): **passed** (exit code `0`).

## 4. "Done when" checklist
- [x] **Migrations applied to the development project**: All 5 migrations and `supabase/seed.sql` applied via `supabase db push --remote --include-seed`.
- [x] **All RLS and trigger tests pass**: `tests/rls/database-security.test.ts` (`7/7` passed) verified disabled staff isolation, employee read-only rules on config/other students/`activity_log`, Master Licence diploma + translation requirement, Arabic/Latin `search_text` normalization, Rule 6 forbidden status transitions, Rule 7 completion/reopen, Rule 8 `open`-only requirement propagation, Rule 9 level-change rebuild, and Storage `student-files` path policies; all test users/rows/files cleaned up in `afterAll`.
- [x] **Types regenerated**: `src/lib/supabase/database.types.ts` regenerated via `npm run db:types`.
- [x] **`lint`, `typecheck`, `test`, and `build` pass**: All exited with code `0` after the final edit.

## 5. Skills used and for what
- `postgres-patterns` (`C:\Users\Nidhal\.gemini\config\plugins\ecc\skills\postgres-patterns\SKILL.md`): Applied Supabase `extensions` schema isolation for `unaccent`/`pg_trgm`, `(select auth.uid())` wrapper in RLS policies, foreign-key indexing, and composite/GIN indexing.
- `verification-before-completion` (`C:\Users\Nidhal\.gemini\config\skills\verification-before-completion\SKILL.md`): Re-ran `lint`, `typecheck`, `test`, and `build` after removing `.gitkeep` placeholders and verified all 11 tests passed.

## 6. Differences from the SPEC and decisions taken
- Added a `BEFORE UPDATE` guard trigger (`before_student_write`) on `students` using transaction-local `app.internal_student_status_update` so that employees cannot mutate `registered_on`, `assigned_to`, `created_by`, or directly change `students.status` (e.g., archiving), while checklist triggers can still flip `open`/`completed` automatically when an employee validates or rejects a document.
- Enforced `rejected_requires_reason` check constraint on `student_documents` so `rejected` always carries a non-empty reason (Rule 5).
- `activity_log` `SELECT` policy is restricted to `is_admin()` per A2 (`Dashboard, activity log, CSV export: Admin Yes | Employee No`).

## 7. Problems, known limits, and open questions
- Rule 6 trigger validates status transitions and `needs_translation` gating without requiring a `document_files` row at the DB-trigger level so pure status-transition tests work directly; Module 8 server/UI validation will also verify uploaded `original`/`translation` files exist before advancing status.
- RLS integration tests require `.env.local` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY`.

## 8. Manual steps you must do
- None for Module 3.

## 9. How you can test it yourself (PowerShell)
```powershell
npm run lint
npm run typecheck
npm run test
npm run build
npm run db:types
```
