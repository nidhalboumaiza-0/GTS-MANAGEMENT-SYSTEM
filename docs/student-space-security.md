# Student Space — Zero-Trust Security Base & Threat Model

Last updated: 2026-12-30 (Stage 7)

## 1. Threat Model

| Actor | Attack Goal | Defense in Place |
| --- | --- | --- |
| Student A (authenticated, valid session) | Read or modify Student B's data, files, applications, or visa | Zero table policies granted to students; all `portal_*` RPCs take **no `student_id` parameter** and resolve the student strictly from `(select auth.uid())`. File access uses `/api/portal/files/[fileId]` which validates ownership server-side and returns uniform `404` for both unknown and forbidden IDs. |
| Student A | Access staff pages, Server Actions, API routes, or internal RPCs | `requireUser()` and `requireAdmin()` require an active `public.profiles` row (students have none). `/api/emails/[id]/attachments/[part]` now enforces `requireUser({ mode: "api" })`. Internal helper `recompute_student_status` / `recompute_student_file_status` are revoked from `authenticated`. |
| Student A | Self-elevate to staff by editing `user_metadata` or inserting a `profiles` row | Rights are never read from `user_metadata`. Mutual-exclusion triggers on both `public.profiles` and `public.student_accounts` forbid a user from holding both roles, even with `service_role`. |
| Student A (disabled, archived, or pending first password change) | Reuse an already-open JWT/session cookie | `public.require_active_portal_student()` checks `student_portal_enabled`, `is_active = true`, `must_change_password = false`, absence from `profiles`, and `students.status <> 'archived'` on **every single call**. Disabling also bans the Auth user and revokes sessions. |
| Student A | Harvest sensitive/internal data (notes, AI confidence, emails, mailbox password, tasks, receipts, full passport, storage paths) | Every `portal_*` RPC returns a strict, hand-picked column allowlist (tested with strict Zod schemas). Sensitive financial documents, receipts, credentials, emails, notes, AI metadata, and `storage_path` values are never included. Passport shows **last 3 characters only**. |
| External attacker / unauthenticated visitor | Brute-force `/portal/login` or `/login` across multiple serverless instances | Database-backed rate limiter (`public.auth_rate_limits`) using SHA-256 hashed keys (`IP` + normalized email hash). Uniform error message on `/portal/login` regardless of unknown email, wrong password, disabled account, or staff account. |
| External attacker | Public account sign-up | Disabled in Supabase Auth (see `docs/go-live.md`); only staff who can edit a student may create that student's account with a 12+ character random temporary password shown once. |
| Compromised browser cache / search engine | Cache or index student personal data | All `/portal` responses carry `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow`. No personal data appears in URLs, logs, or error messages. |
| Non-owner employee | Create, disable, or reset a student portal account for another employee's student | Server actions verify `can_edit_student(student_id)` and database queries enforce the same ownership check. |
| Unverified AI decision | Announce an acceptance or refusal to a student before staff verification | `applications.status_set_by_ai` + `status_confirmed_at`: unconfirmed AI decisions appear to students as `"submitted"` (in review) until a staff member confirms them. |
| Old internal rejection reason | Expose internal staff commentary to a student | `student_documents.rejection_visible_to_student` defaults to `false` for all existing rows; only approved reasons are returned by `portal_get_documents()`. |

## 2. Narrow Secret-Key Exceptions (`/api/portal/files/[fileId]` & `/api/portal/documents/*`)

Student-initiated uses of `SUPABASE_SECRET_KEY` (`createAdminClient()`):
- **Download (`GET /api/portal/files/[fileId]`)**:
  1. Verifies the caller's session via `createClient().auth.getUser()`.
  2. Calls `service_role`-only RPC `public.portal_get_file_access(p_user_id, p_file_id)` which re-checks `student_portal_enabled`, `portal_allow_files`, active/non-archived account, password-change completion, file ownership, and non-sensitive/non-receipt kind.
  3. On any failure (wrong ID, wrong student, feature disabled, sensitive file), returns uniform `404 Not Found` with `Cache-Control: no-store`.
  4. Only on success creates a **60-second** signed URL for that single object and streams it with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox; default-src 'none'`.
- **Upload (`POST /api/portal/documents/upload-url` + `POST /api/portal/documents/complete-upload`)**:
  1. Browser uploads directly to Supabase Storage via a short-lived signed upload URL (`{studentId}/{studentDocumentId}/{uuid}.{ext}`).
  2. `portal_prepare_document_upload(p_user_id, p_student_document_id, p_mime_type, p_size)` verifies active non-archived student account, agency-scoped `student_portal_enabled` and `student_portal_allow_files`, strict document ownership, non-sensitive/non-excluded, `status in ('missing', 'rejected')`, PDF/JPEG/PNG allowlist, and `<= 10 MB`.
  3. `complete-upload` downloads the uploaded object's header bytes to verify **real magic bytes** (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`) and exact size before calling `portal_complete_document_upload(...)`; mismatched/spoofed objects are deleted immediately.
  4. On success, `document_files` records `uploaded_by_student_id` (never putting students in `profiles`), `student_documents.status` transitions atomically to `received`, and `notifications` (`type = 'student_document_uploaded'`) are created for **both the assigned employee and active director(s) of the student's agency**.

## 3. Audit of `SECURITY DEFINER` / `authenticated` Database Functions

| Function Group | Granted to `authenticated`? | Internal Guard | Student Result |
| --- | --- | --- | --- |
| `portal_get_session()`, `portal_complete_password_change()` | Yes | Requires `student_accounts` row (`is_active`, non-archived, not in `profiles`) | Only own minimal session state |
| `portal_get_home()`, `portal_get_documents()`, `portal_get_applications()`, `portal_get_visa()`, `portal_get_profile()` | Yes | `require_active_portal_student()` (strict allowlist, no `student_id` param) | Only own safe data |
| `portal_get_file_access(uuid, uuid)` | **NO** (`service_role` only) | Re-checks account + `portal_allow_files` + ownership + non-sensitive | Called only by `/api/portal/files/[fileId]` |
| `require_active_portal_student(boolean)` | **NO** (internal helper) | Revoked from `public, anon, authenticated` | Refused |
| `check_and_record_login_attempt(...)`, `reset_login_attempts(...)` | **NO** (`service_role` only) | Revoked from `public, anon, authenticated` | Refused |
| `recompute_student_status(uuid)`, `recompute_student_file_status(uuid)` | **NO** (revoked in Stage 7) | Trigger / `service_role` only | Refused |
| `is_admin()`, `is_active_staff()`, `can_edit_student(uuid)` | Yes (RLS helpers) | Always returns `false` for users with no active `profiles` row | `false` |
| `search_students(...)`, `get_employee_dashboard_data()`, `get_admin_dashboard_data()`, `_dashboard_core_payload(...)`, `_stats_*` | Yes (staff RPCs) | Early-return empty/raise when `not public.is_active_staff()` / `not public.is_admin()` | Empty or refused |
| All admin mutation RPCs (`save_*`, `copy_requirements`, `merge_universities`, `apply_*`, `safe_delete_document_type`, `mark_requirement_list_verified`) | Yes | `if not (select public.is_admin()) then raise exception 'Forbidden'; end if;` | Refused |
| All staff mutation RPCs (`add_manual_student_document`, `update_student_document_settings`, `set_student_document_excluded`, `delete_manual_student_document`, `create_visa_student_file`, `create_scholarship_student_file`, `save_application_documents`, `set_student_archive_state`, `assign_visa_type_to_student_file`, `log_activity`) | Yes | Require `is_active_staff()` and/or `can_edit_student(...)` | Refused |
| `record_ai_usage(...)`, `match_students_by_name(...)`, `log_profile_role_change()` | **NO** (`service_role` only) | Revoked from `public, anon, authenticated` | Refused |
