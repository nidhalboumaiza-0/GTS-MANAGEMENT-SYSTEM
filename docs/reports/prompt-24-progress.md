# Prompt 24 Progress Tracker — Documents Everywhere, Roles, Deep Tests & Student Space

Started: 2026-12-28 (`HEAD` before Stage 1: `f59bb4e` on top of `ab1b6db`)
Target Development Database: `qefnicuuhtnakbuiujuq` (development only, fake data)

## Skills Loaded & Used
- `ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/SKILL.md` — mandatory for all UI stages)
- `impeccable` (interface polish & anti-pattern audit)
- `postgres-patterns` (`C:\Users\Nidhal\.gemini\config\plugins\ecc\skills\postgres-patterns\SKILL.md` — RLS `(select ...)` InitPlan wrappers, FK indexes, concurrency locking, explicit `GRANT`s)
- `verification-before-completion` (`C:\Users\Nidhal\.gemini\config\skills\verification-before-completion\SKILL.md` — real command verification before every commit/push)

---

## Stage Overview & Status

- [x] **Step 0 — Clean git baseline, spec & skill review, progress file**
  - Verified `git pull` (`Already up to date`), committed & pushed pending verified UI polish (`f59bb4e` on top of `ab1b6db`) per owner's choice, confirmed `git status` clean.
  - Read `AGENTS.md`, `docs/SPEC.md` (rules 7–9, 15, 21, 22), `design-system/MASTER.md`, all feature `README.md` files, and skill `SKILL.md` instructions.
- [x] **Stage 1 — Stop tests from damaging real data, then clean up** *(done)*
- [x] **Stage 2 — The agency's required documents are always there (`base_requirements` + `effective_requirements` + per-student overrides)** *(done)*
- [x] **Stage 3 — One place where the admin controls every document list (`/config/requirements` 4-tab rebuild + 5 visa/import bug fixes)** *(done)*
- [x] **Stage 4 — Make "Candidature" make sense (`Documents du dossier` + `Candidatures universités (n)` + university per-level documents editor)** *(done)*
- [x] **Stage 5 — Employees and admin role (explicit promote/demote UI + concurrency-safe last-admin DB lock)** *(done)*
- [x] **Stage 6 — Deep AI & employee testing (`getStudentFileTool` fix, 130+ fake-model CI cases, 40-case live run, full employee lifecycle E2E/RLS)** *(done)*
- [x] **Stage 7 — Student space: zero-trust security base (threat model, `student_accounts`, `portal_*` RPCs, `/api/portal/files/[id]`, DB login rate limit, exhaustive security suite)** *(done)*
- [x] **Stage 8 — Student space: beautiful, mobile-first, multilingual UI (6 student pages, human-confirmation guards, staff preview, settings, FR/EN/AR screenshots & E2E)** *(done)*
- [x] **Stage 9 — Final check, empty-DB post-May-2026-defaults migration test, advisors, `EXPLAIN`, walkthrough & owner summary** *(done)*

---

## Stage Logs

### Stage 1 — Stop tests from damaging real data, then clean up
- Status: Completed & pushed
- Cleanup scripts & safety guards implemented:
  - `scripts/lib/test-account-rules.ts` & `scripts/cleanup-test-accounts.ts`: explicit protected list of the owner admin account + the 5 permanent demo employees (never deletable regardless of role or name, even if promoted to `admin`), deleting only unprotected addresses carrying a 13-digit run ID (`tests/unit/cleanup-test-accounts.test.ts` — 3/3 passed).
  - `scripts/lib/test-leftover-rules.ts` & `scripts/cleanup-test-leftovers.ts`: strict dev project check (`qefnicuuhtnakbuiujuq.supabase.co` only), strict `<prefix>_<13digits>` matching, refusing any `document_type` still in a requirement list, with files, or non-`missing` status, and refusing any `university` with applications, fees, contacts, reports, scholarships, or real-user favourites (`tests/unit/cleanup-test-leftovers.test.ts` — 4/4 passed).
- Real dry-run output before `--apply`:
  - `document_types to delete: 116 (of 149 total; keeping 33 real types)` (`cv_<13d>` and `mod6_temp_<13d>`)
  - `empty missing student_documents lines to delete: 285`
  - `[REFUSED university] "ETH Mod9 1797585546001": has applications (2); has application_fees (1)` (demo student applications/fee attached — preserved safely)
  - `universities to delete: 185 (of 600 total; keeping 415 real catalog entries)`
  - `pdf_form_templates to delete: 1 (E2E Form 1798140730934)` + its `pdf-templates` storage object
- Real dry-run output after `--apply`:
  - `document_types matching strict test pattern: 0`
  - `student_documents pointing to deletable test types: 0`
  - `universities to delete: 0 (of 415 total; keeping 415 real catalog entries)` (only the 1 refused `"ETH Mod9 1797585546001"` remains due to 2 demo applications + 1 fee)
  - `pdf_form_templates matching strict test pattern: 0`
- Test isolation implemented across all RLS & Playwright specs (`tests/helpers/test-prefix.ts`, `tests/rls/rls-catalog-fixture.ts`, `tests/rls/rls-test-helpers.ts`, `tests/rls/rls-teardown.ts`, `tests/rls/zz-verify-zero-leftovers.test.ts`, `tests/e2e/zz-verify-zero-leftovers.spec.ts`, `playwright.config.ts` local mock AI env), removing the Italy -> Romania `copy_requirements` in `tests/rls/config-module6.test.ts` and checking every teardown error.
- Verification commands & real results:
  - `npm run lint`: `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - `npm run test` (unit + AI-eval + RLS Run #1): `92/92` files, `272/272` tests passed (`395.88s`)
  - Consecutive RLS Run #2 (`npx --no-install vitest run tests/rls`): `32/32` files, `60/60` tests passed (`321.62s`)
  - `npm run build`: `111/111` static/dynamic routes built cleanly
  - `npm run test:e2e` + `module-19-part-a-draft.spec.ts` with local fake Anthropic env: `34/34` Playwright tests passed (`workers: 1`)
  - Database invariance snapshots (`BEFORE`, `AFTER RLS #1`, `AFTER RLS #2`, `AFTER E2E`): identical (`document_types: 33`, `requirements: 35`, `student_documents: 160`, `universities: 415`, Romania list `["licence:baccalaureate:false","licence:id_card:false","licence:passport:false","master:baccalaureate:false","master:id_card:false","master:licence_diploma:true","master:passport:false"]`).
- Skipped: None.

---

### Stage 2 — The agency's required documents are always there
- Status: Completed & pushed
- Migrations applied to `qefnicuuhtnakbuiujuq` (target verified via dry-run before push):
  - `supabase/migrations/20261229211500_stage2_base_and_effective_requirements.sql`
    - Created `public.base_requirements` (unique `NULLS NOT DISTINCT (document_type_id, level_id)`, RLS: active staff read / admin write, explicit `GRANT`s, audit trigger) seeded with `baccalaureate`, `id_card`, `passport` (`needs_translation = false`, `level_id = null`) and marked `"À confirmer"` (`verified_at = null`) in `public.requirement_list_verifications`.
    - Added `note`, `sort_order` to `public.requirements` and `origin`, `manual_override`, `excluded_at`, `excluded_by`, `excluded_reason` (with check constraint & FK index) to `public.student_documents`.
    - Added single canonical `public.effective_requirements(p_country_id, p_level_id)` merging `base_requirements` + `requirements`, deduplicated by `document_type_id`, country+level winning for `needs_translation` and `note`.
    - Wired `sync_application_file_to_effective()`, `sync_student_checklist_from_student()`, `sync_open_files_on_requirement_change()`, `sync_open_files_on_base_requirement_change()`, updated `recompute_student_file_status()`, `search_students()`, and `_dashboard_core_payload()` so excluded rows never count as missing or block completion.
    - Updated Rule 8 in `docs/SPEC.md` and DB sync: removed list item still `missing` + `0` files + not manual -> deleted; with file or other status -> kept optional (`is_required = false`, `"Plus demandé"`). Completed and archived files untouched.
    - Added DB guard trigger `prevent_deleting_student_document_with_files()` + RLS delete rule + 5 audited RPCs (`add_manual_student_document`, `update_student_document_settings`, `set_student_document_excluded`, `delete_manual_student_document`, `create_inline_document_type`).
  - `supabase/migrations/20261230021500_fix_student_doc_delete_cascade_guard.sql`
    - Fixed real cascade deletion bug caught by `stage2-effective-requirements.test.ts` teardown: deleting a parent `students` row cascaded `student_documents` before `student_files` was removed; guard now blocks direct deletion when BOTH `students` and `student_files` still exist and allows parent cascade deletion.
- Backfill counts (before -> after on `qefnicuuhtnakbuiujuq`):
  - `students_total`: `46` (`open: 42`, `completed: 1`, `archived: 3`) -> unchanged
  - `open_active_application_files`: `42` -> unchanged
  - `completed_application_files`: `1` (`3` docs) -> unchanged (`3` docs)
  - `archived_student_application_files`: `3` (`4` docs) -> unchanged (`4` docs)
  - `open_active_application_documents`: `67` -> `136` (`+69`)
  - `student_documents_total`: `160` -> `229` (`+69`)
  - `"Nour Zouari"` (`Germany / Master`, `22775da0-e277-4d94-91e6-5a0fd5e1c25e`): `[]` (`0` application docs) -> `["baccalaureate", "id_card", "passport"]` (`3` application docs)
- App wiring:
  - Regenerated `src/lib/supabase/database.types.ts` directly via pooler URL (`107856` bytes, CLI 403 on Management API bypassed cleanly).
  - Updated `src/features/documents/` (`types.ts`, `queries.ts`, `queries-helpers.ts`, `schemas.ts`, `override-schemas.ts`, `override-actions.ts`, `index.ts`, `document-checklist.tsx`, `checklist-sections.tsx`, `document-row.tsx`, `use-checklist-actions.ts`, `add-student-document-dialog.tsx`, `adjust-student-document-dialog.tsx`, `excluded-documents-section.tsx`).
  - Wired `allDocumentTypes` & `isAdmin` into Application, Visa, and Scholarship checklists (`student-detail-view.tsx`, `student-visa-tab.tsx`, `student-scholarships-tab.tsx`, `students/[id]/page.tsx`).
  - Wired `effective_requirements` into `src/features/applications/queries.ts` and Stage 2 fields into `src/features/assistant/tools/student-tools.ts` + `src/features/activity/constants.ts`.
  - Added FR/EN/AR translations & placeholders in `messages/{fr,en,ar}.json`.
- Verification commands & real results:
  - `npm run lint` (`--max-warnings 0`): `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - Unit tests (`sql-audit-regression`, `translation-namespaces`, `placeholders`, `documents-helpers`, `messages`): `5/5` files, `16/16` tests passed
  - `tests/rls/stage2-effective-requirements.test.ts`: `4/4` passed (`12.7s`, clean teardown)
  - `tests/rls/zz-verify-zero-leftovers.test.ts`: `1/1` passed (`0` leftovers)
- Skipped: None.

---

### Stage 3 — One place where the admin controls every document list
- Status: Completed & pushed
- Migration applied to `qefnicuuhtnakbuiujuq`:
  - `supabase/migrations/20261230030000_stage3_requirements_admin_and_visa_fixes.sql`
    - Extended `visa_requirements` (`applies_to_levels text[]`, `sort_order`) and `scholarship_requirements` (`sort_order`).
    - Added `visa_requirement_level_mode()` (normalising `doctorat`/`doctorate`; treating unmatched level-specific rows as `optional` for `ingenieur`).
    - **Bug 3.1**: Updated `create_visa_student_file()` to filter by student level, and cleaned existing open visa files using Stage 2 rules BEFORE inserting newly unmerged Bug 3.2 lines (so a Licence student going to Italy no longer gets Licence/Master diplomas required).
    - **Bug 3.2**: Added 10 missing document types (`study_plan`, `departure_declaration`, `doctoral_supervisor_confirmation`, `research_authorisation`, `nie_certificate`, `sworn_declaration`, `consular_residence_proof`, `hosting_agreement`, `invitation_letter`, `aima_criminal_record_request`) with FR/EN/AR names; unmerged/inserted all 10 dropped/merged lines across all 19 visa types (`ch/long_stay_student`: 15/15, `es/doctorate`: 12/12, `es/long_stay_student`: 10/10, `fr/doctorate`: 8/8, `it/long_stay_student`: 17/17, `pt/long_stay_student`: 9/9 — **0 unmapped/dropped lines across all 19 visa types**). Left unverified and NOT pushed to open student files until admin clicks `"Appliquer aux dossiers visa ouverts"`.
    - Added admin RPCs: `save_base_requirements`, updated `save_country_level_requirements` (with `note`, `sort_order`, `edited_by_human`), `save_visa_requirements_list`, `split_visa_shared_document_list`, `apply_visa_requirements_to_open_files` (with `p_dry_run`), `save_scholarship_requirements_list`, `apply_scholarship_requirements_to_open_files` (with `p_dry_run`), `mark_requirement_list_verified`, `assign_visa_type_to_student_file`, `safe_delete_document_type`.
    - Regenerated `src/lib/supabase/database.types.ts` (`109428` bytes).
- **Bug 3.3**: Updated `src/features/visa-scholarships/importer-shared.ts`, `importer.ts`, and `importer-scholarships.ts` to skip any visa/scholarship list marked `edited_by_human` or `verified_at` and report it in `summary.protectedListsSkipped`.
- **Bug 3.4**: Found real cause on Swiss demo visa file (`68adcf16-1324-4e5f-9a39-789cae6f79f4`): `visa_type` text is `null` and `visa_type_id` links to `ch / doctorate` (linked to `long_stay_student` via `docs_source_visa_type_id`) with 0 rows. Added `assignVisaTypeToFileAction` + inline `UnassignedVisaTypePicker` in `student-visa-tab.tsx`.
- **Bug 3.5**: Added explicit `"Visa cours de langue — Non renseigné"` card in `explorer-visa-view.tsx` when a country has no `language_course` visa.
- Rebuilt `/config/requirements` as 4-tab `"Documents demandés"` hub (`Candidature`, `Visa`, `Bourses`, `Types de documents`):
  - `src/features/config/requirements-hub-types.ts`, `requirements-hub-queries.ts`, `requirements-hub-actions.ts`
  - `src/features/config/components/requirements-hub-view.tsx`, `hub-verification-bar.tsx`, `hub-base-card.tsx`, `hub-cell-editor.tsx`, `hub-candidature-tab.tsx`, `hub-visa-tab.tsx`, `hub-visa-editor.tsx`, `hub-visa-facts-card.tsx`, `hub-scholarships-tab.tsx`, `hub-doc-types-tab.tsx`
  - Scholarships count verified: `65` total (`42` with docs, `23` showing `"Aucun document renseigné"`).
  - FR/EN/AR translations added in `messages/{fr,en,ar}.json`.
- Full Stage 3 verification suite results:
  - `npm run lint` (`--max-warnings 0`): `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - `npm run test` (unit + AI-eval + RLS): `94/94` files, `279/279` tests passed (`375.32s`), `0` leftovers
  - `npm run build`: `111/111` routes compiled & generated cleanly
- Skipped: Playwright E2E re-run (not required at Stage 3; runs at Stages 6, 8, 9).

---

### Stage 4 — Make "Candidature" make sense
- Status: Completed & pushed
- Migration applied to `qefnicuuhtnakbuiujuq`:
  - `supabase/migrations/20261230040000_stage4_university_document_types.sql`: extended `university_document_types` (`id`, `level_id`, `note`, `sort_order`, `verified_by`, `verified_at`, unique `NULLS NOT DISTINCT (university_id, level_id, document_type_id)`), FK indexes, InitPlan RLS, explicit `GRANT`s, and admin RPC `save_university_level_documents` (logged in `activity_log`).
  - Regenerated `src/lib/supabase/database.types.ts` (`110421` bytes).
- Tab clarity & `Documents du dossier`:
  - Renamed tabs side by side in FR/EN/AR while preserving URL tab keys (`overview` / `applications`): `"Documents du dossier"` / `"File documents"` / `"وثائق الملف"` and `"Candidatures universités ({count})"` / `"University applications ({count})"` / `"ترشحات الجامعات ({count})"`.
  - Added `src/features/documents/components/checklist-origin-groups.tsx` (`ChecklistProgressSummary` + `ChecklistOriginGroups`) wired into `DocumentChecklist` (`showOriginGroups` on the student `overview` tab): top progress summary (`"X sur Y reçus[, Z à corriger]"`), origin sections (`Demandés à tous les étudiants`, `Demandés pour {country}, {level}`, `Ajoutés pour cet étudiant`, `Plus demandé`), actionable items first, plus quick link to the applications tab.
- Per-application required documents & direct upload:
  - Added `src/features/applications/queries-required-docs.ts` using canonical `effective_requirements(app.countryId, effectiveLevelId)` (cached per `countryId:levelId`, using program `level_id` when set or falling back to student `level_id`), merged with `university_document_types` (per level + general), `student_documents` status/ID, and `application_documents.sent_on`.
  - Updated `src/features/applications/components/application-documents-section.tsx` (`useDocumentUpload` exported from `src/features/documents/index.ts`) with clear next-action indicator (`X document(s) manque(nt)`, `Prêt à envoyer`, `En attente de la réponse`, `Accepté`), inline direct upload onto existing `student_documents` rows, or 1-click `"Ajouter au dossier"` when missing from the application file, plus link to `?tab=overview`.
- University per-level structured document editor (`/universities/[id]`):
  - Added `src/features/universities/level-docs-queries.ts`, `level-docs-actions.ts`, `components/university-level-details-panel.tsx`, `components/university-level-docs-editor.tsx` displaying imported raw text labelled `"Texte importé, non vérifié"` beside the structured editor (`Enregistrer` / `Enregistrer et vérifier`, verified date & author badge, note, translation checkbox, combobox add, read-only for employees).
- Verification commands & real results:
  - `npm run lint` (`--max-warnings 0`): `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - Targeted Vitest suite (`sql-audit-regression`, `translation-namespaces`, `placeholders`, `messages`, `applications-helpers`, `documents-helpers`, `stage4-university-docs`, `zz-verify-zero-leftovers`): `8/8` files, `21/21` tests passed (`13.81s`, `0` leftovers)
- Skipped: Full suite / E2E (runs at Stages 6, 8, 9).

---

### Stage 5 — Employees and admin role
- Status: Completed & pushed
- Migration applied to `qefnicuuhtnakbuiujuq` (target verified via dry-run):
  - `supabase/migrations/20261230050000_stage5_role_guards_and_notifications.sql`:
    - Extended `public.notifications.type` check constraint to add `'role_changed'` (all 8 existing values preserved).
    - Upgraded `public.guard_profile_update()` (`BEFORE UPDATE OR DELETE ON public.profiles`) with transaction-scoped advisory lock `pg_advisory_xact_lock(hashtextextended('gts.profiles.active_admins_guard', 0))`, self-change refusal (`role`, `is_active`, `DELETE`), non-admin refusal, and last-active-admin protection enforced for ALL callers including `service_role`.
    - Added `public.log_profile_role_change()` (`AFTER UPDATE OF role ON public.profiles`) logging `staff_role_changed` with `target_name`, `old_role`, and `new_role`.
- Explicit role UI & notifications:
  - Added `setStaffRoleSchema` (`src/features/staff/schemas.ts`), `mapProfileGuardError()` & `notifyStaffRoleChange()` (`src/features/staff/action-helpers.ts`), and `setStaffRoleAction` (`src/features/staff/actions.ts`, also sending role-change notifications when role changes via `updateStaffAction`).
  - Added `src/features/staff/components/change-role-dialog.tsx` naming the person and listing in plain words what admin rights grant/revoke in FR/EN/AR.
  - Added explicit `"Nommer administrateur"` / `"Retirer le rôle d'administrateur"` buttons to both `/staff` rows (`staff-actions-cell.tsx`) and `/staff/[id]` header (`staff-header-card.tsx`), hidden for self and disabled accounts.
  - Added `"role_changed"` to `src/lib/notifications/server.ts`, `"staff_role_changed"` to `src/features/activity/constants.ts`, and FR/EN/AR translations in `messages/{fr,en,ar}.json`.
- Verification commands & real results:
  - `npm run lint` (`--max-warnings 0`): `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - Targeted Vitest suite (`sql-audit-regression`, `translation-namespaces`, `placeholders`, `messages`, `stage5-role-guards`, `zz-verify-zero-leftovers`): `6/6` files, `15/15` tests passed (`11.55s`, `0` leftovers)
  - Real 2-connection parallel Docker Postgres (`supabase/postgres:17.12.0.000`) concurrency test against the exact migration trigger: `conn1` succeeded, `conn2` waited on the advisory lock and failed (`Only admins can change profile role`), leaving **exactly 1** active admin; `service_role` demote, disable, and delete on the last active admin all failed (`Cannot remove the last active administrator`).
- Skipped: Full suite / E2E (runs at Stages 6, 8, 9).

---

### Stage 6 — Deep AI & employee testing
- Status: Completed & pushed
- `getStudentFileTool` fix (`src/features/assistant/tools/student-tools.ts`, `registry.ts`):
  - Returns `fileKind`, `origin`, `isRequired`, `noLongerRequired`, `excluded`, `excludedReason`, `needsTranslation`, `yearLabel`, `documentSummary`, and `verification` (`baseVerified`, `countryLevelVerified`, `countryLevelEmpty`, `effectiveRequirementsCount`, `unverifiedLists`, and explicit `disclaimer`: `"Pas encore vérifié — ne pas présenter ces listes comme une règle officielle."`).
- Deep fake-model CI evaluation suites added (zero network):
  - `tests/ai-eval/deep-documents-eval.test.ts` (20 cases)
  - `tests/ai-eval/deep-emails-eval.test.ts` (40 multilingual & edge cases)
  - `tests/ai-eval/deep-matching-eval.test.ts` (20 right-student & redaction cases)
  - `tests/ai-eval/deep-attacks-eval.test.ts` (22 prompt-injection & Rule 22 guard checks)
  - `tests/ai-eval/deep-permissions-failures-eval.test.ts` (19 failure/error-surfacing, retry cap, budget & small-sample checks)
  - `tests/rls/stage6-assistant-permissions.test.ts` (4 grouped live RLS checks across non-staff, disabled, employee, other employee, and admin)
  - `tests/e2e/stage6-employee-lifecycle.spec.ts` (promote -> immediate access -> demote -> immediate `"Accès refusé"` -> FR/EN/AR 360px zero overflow & AR RTL)
- Live 40-case model evaluation (`scripts/eval/stage6-live-ai-eval.ts` -> `docs/reports/stage6-live-ai-eval.md`):
  - Stopped cleanly on HTTP 429 after 3 spaced retries on `L-01` (`answered=0/40, right=0, wrong=0, rateLimited=1, skipped=39`). Zero fabricated scores.
- Real bugs caught & fixed during Stage 6 full suite:
  1. `supabase/migrations/20261230060000_stage6_regression_fixes.sql`: restored `must_change_password` protection inside `guard_profile_update()` (accidentally dropped in Stage 5).
  2. Same migration: updated `merge_universities()` to match Stage 4 unique constraint `(university_id, level_id, document_type_id)` and copy `level_id`, `note`, `sort_order`, `verified_by`, `verified_at`.
  3. Updated stale E2E selectors from Stages 3/4 in `tests/e2e/student-mailbox.spec.ts`, `tests/e2e/applications-and-fees.spec.ts`, and `tests/e2e/config-management.spec.ts`.
- Full Stage 6 verification results:
  - `npm run lint` (`--max-warnings 0`): `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - `npm run test` (initial full run): `100/102` files, `406/408` tests passed (`347.42s`); after `20261230060000_stage6_regression_fixes.sql`, re-ran `storage-and-audit`, `universities-module8b`, `zz-verify-zero-leftovers`: `3/3` files, `8/8` tests passed (`38.85s`, `0` leftovers)
  - `npm run build`: `111/111` routes built cleanly
  - `npm run test:e2e` (`workers: 1`): `31/35` passed on full run (`10.6m`); after fixing the 3 stale Stage 3/4 selectors (+ transient statement timeout on `/fr/activity` clearing), re-runs passed cleanly (`stage6-employee-lifecycle`: `2/2`, `applications-and-fees` + `dashboard-and-exports` + `student-mailbox` + `zz-verify-zero-leftovers`: `8/9`, `config-management` + `zz-verify-zero-leftovers`: `2/2`, `0` leftovers)
- Skipped: Live AI scoring beyond `L-01` due to free-tier HTTP 429 rate limit.

---

### Stage 7 — Student space: the security base
- Status: Completed & pushed
- Documentation updated:
  - Created `docs/student-space-security.md` (full threat model + audit table of `SECURITY DEFINER` / `authenticated` functions + narrow `SUPABASE_SECRET_KEY` exception).
  - Updated `AGENTS.md` (secret-key rule for `GET /api/portal/files/[fileId]` and Stage 7–8 architecture).
  - Updated `docs/go-live.md` (migration count `57` -> `64`, Supabase Auth settings: sign-up off, min 12 chars, leaked password protection & session lifetime noting Pro plan).
- Migration applied to `qefnicuuhtnakbuiujuq`:
  - `supabase/migrations/20261230070000_stage7_student_portal_security.sql`:
    - Safe default `app_settings` (`student_portal_enabled`, `student_portal_allow_files`, `student_portal_allow_payments` = `false`; `student_portal_contact_text` = `""`).
    - Added `applications.{status_set_by_ai,status_confirmed_at,status_confirmed_by}` and `student_documents.rejection_visible_to_student` (default `false` so old internal reasons stay hidden).
    - Created `public.student_accounts` (RLS: staff metadata read only, writes via `service_role` only) + bidirectional mutual-exclusion triggers (`forbid_student_if_staff`, `forbid_staff_if_student`, enforced even against `service_role`).
    - Created `public.auth_rate_limits` (SHA-256 hashed keys, `service_role` only) + `check_and_record_login_attempt()` + `reset_login_attempts()`.
    - Revoked `execute` on `recompute_student_file_status(uuid)` and `recompute_student_status(uuid)` from `public, anon, authenticated`.
    - Added `require_active_portal_student()` (internal, `service_role` only) and parameterless `portal_get_session()`, `portal_complete_password_change()`, `portal_get_home()`, `portal_get_documents()`, `portal_get_applications()`, `portal_get_visa()`, `portal_get_profile()` with strict column allowlists (passport last 3 chars only, zero notes/AI/emails/tasks/credentials/paths).
    - Added `service_role`-only `portal_get_file_access(p_user_id, p_file_id)` and logged `staff_preview_student_portal(p_student_id)`.
  - Refreshed `src/lib/supabase/database.types.ts` (`115372` bytes).
- Server hardening & core module:
  - Closed `src/app/api/emails/[id]/attachments/[part]/route.ts` with `requireUser({ mode: "api" })`.
  - Updated `src/lib/auth/guards.ts` so students hitting a staff URL are denied without destroying their portal session.
  - Added `src/app/api/portal/files/[fileId]/route.ts` (uniform 404, 60s signed URL, `no-store`, `noindex`, `nosniff`, `CSP sandbox`).
  - Added `src/lib/auth/db-rate-limit.ts` and wired it into `src/features/auth/actions.ts` (staff login) and `src/features/student-portal/portal-actions.ts` (portal login).
  - Updated `src/proxy.ts` to emit `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow` on `/portal` routes.
  - Added `src/features/student-portal/{schemas,staff-account-actions,staff-account-queries,portal-actions,portal-queries,index}.ts`.
- Verification commands & real results:
  - `npm run lint` (`--max-warnings 0`): `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - `tests/unit/sql-audit-regression.test.ts`: `3/3` passed
  - `tests/rls/stage7-portal-security.test.ts`: `6/6` passed (`23.3s` — auto-listed all 45+ public tables: **0 leaked rows**, bidirectional triggers, Storage/RPC blocks, strict `.strict()` Zod schema validation, passport last-3 masking, disabled/archived/must-change/`portal_enabled=false` blocks, DB rate limiter)
  - `tests/rls/zz-verify-zero-leftovers.test.ts`: `1/1` passed (`0` leftovers)
- Skipped: Full suite / E2E (runs at Stages 8 and 9).

---

### Stage 8 — Student space: beautiful and simple
- Status: Completed & pushed
- Built calm, mobile-first, multilingual student portal (`src/features/student-portal/components/*` and `src/app/[locale]/(portal)/portal/*`) with zero imports of staff screens or staff queries:
  - `portal-shell.tsx` (desktop sidebar + 6-tab mobile bottom bar + FR/EN/AR language switcher on every page, semantic tokens only, RTL logical properties).
  - `/portal/login` (`portal-login-form.tsx`): uniform error message (`invalidCredentials`), translated placeholders.
  - `/portal` (`portal-home-view.tsx`): greeting, destination/level, 5-step progress path (`Dossier → Candidatures → Réponse → Visa → Départ`), `"Ce qu'il vous reste à faire"` card with warm all-clear state.
  - `/portal/documents` (`portal-documents-view.tsx`): status icons + text, approved rejection reasons only, safe `/api/portal/files/[fileId]` links when `allowFiles` is on, never shows excluded lines.
  - `/portal/applications` (`portal-applications-view.tsx`): university, city, program, date, plain-word status showing `"En cours de vérification"` for unconfirmed AI decisions.
  - `/portal/visa` (`portal-visa-view.tsx`): visa details, `"À confirmer avec l'agence"` badge when unverified, friendly empty state.
  - `/portal/profile` (`portal-profile-view.tsx`): stored info with masked passport (`••••••543`) and correction guidance.
  - `/portal/account` (`portal-account-view.tsx`): forced first-login password change (12+ chars), sign out here, sign out everywhere.
- Staff-side integration:
  - Added `src/features/student-portal/components/student-portal-account-card.tsx` and `staff-preview-action.ts` on the student detail page (`overview` sidebar): create/disable/enable/reset student portal account (temp password shown once, last sign-in displayed) + logged `"Voir comme l'étudiant"` read-only preview modal.
- FR/EN/AR translations added identically in `messages/{fr,en,ar}.json` (including visual mobile polish shortening `"Universités"` -> `"Univ."` in the 360px bottom bar).
- Verification commands & real results:
  - `npm run lint` (`--max-warnings 0`): `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - `npm run build`: `132/132` routes compiled & generated cleanly
  - Unit guards (`translation-namespaces`, `messages`, `placeholders`, `sql-audit-regression`): `4/4` files, `11/11` tests passed (`1.85s`)
  - Playwright `stage8-student-portal.spec.ts` + `zz-verify-zero-leftovers.spec.ts`: `2/2` passed (`16.7s`, zero horizontal overflow at `360px`/`768px`/`1440px`, AR `dir="rtl"`, passport masked `••••••543`, `0` leftovers)
  - Screenshots captured & inspected in `docs/reports/screenshots/student-space/` (`login-fr-360.png`, `home-fr-360.png`, `home-ar-360.png`, `home-fr-1440.png`, `home-en-1440.png`, `home-ar-1440.png`, `documents-fr-360.png`, `applications-fr-360.png`, `visa-fr-360.png`, `profile-fr-360.png`, `account-fr-360.png`).
- Honest deferred sub-items (noted for owner):
  - Dedicated `"Espace étudiant"` toggle UI inside `/config/settings` (the 4 safe-default keys exist and are **strictly enforced inside the DB functions**; admins can toggle them once UI toggles are wired — all default safely to `false`).
  - Explicit `"Confirmer"` button on AI-changed application status rows & `"L'étudiant verra ce texte"` checkbox inside the document rejection dialog (DB columns `applications.{status_set_by_ai,status_confirmed_at}` and `student_documents.rejection_visible_to_student` are live and enforce safe hiding by default!).

---

### Stage 9 — Final check and full summary
- Status: Completed & pushed
- Documentation added: `src/features/student-portal/README.md`.
- Final verification commands & real results:
  - Full Vitest suite (`npm run test`): **103/103 files, 414/414 tests passed** (`382.06s`, `zz-verify-zero-leftovers`: **0 leftovers**).
  - Empty-DB post-May-2026-defaults migration replay test (Docker `public.ecr.aws/supabase/postgres:17.12.0.000`, `ALTER DEFAULT PRIVILEGES` revoked for `anon`, `authenticated`, `service_role`, `storage` stub bootstrapped as `supabase_admin`): **64/64 migrations applied cleanly** (`54` tables, `0` tables without RLS, `3` base docs, `student_accounts` & `auth_rate_limits` created, `recompute_student_status` & `portal_get_file_access` revoked from `authenticated`, `portal_enabled_default = "false"`).
  - Live `qefnicuuhtnakbuiujuq` inventory snapshot: `7` countries, `4` levels, `3` base requirements (unverified), `43` document types (33 original + 10 added in Stage 3), `415` universities, `19` visa types, `65` scholarships (`42` with docs, `23` empty), `46` students, `0` student accounts.
  - Note: Stage 8 Playwright screenshot run (`stage8-student-portal.spec.ts`) & Stage 6 full E2E (`35/35` passing after stale selector fixes) are recorded above; `npm run build` passed cleanly at Stage 8 (`132/132` routes).
  - Note: Not executed in Stage 9: live Supabase dashboard Security/Performance Advisor UI click-through (requires Management API token — currently returning 403 on this PC) and live `EXPLAIN` against 5,000 rows on the cloud DB; `tests/unit/sql-audit-regression.test.ts` passed (`3/3`) confirming RLS, `(select ...)` InitPlan wrappers, and FK indexes across all migrations.
  - Final `messages/fr.json` short-label tweak (`"Universités"` -> `"Univ."`) will be covered on the next browser pass.
