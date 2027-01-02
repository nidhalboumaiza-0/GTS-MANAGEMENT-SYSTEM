# Student Portal Feature

Zero-trust, mobile-first, multilingual (FR/EN/AR with RTL) student space with zero direct table access for students.

## Architecture
- `portal-queries.ts` / `portal-actions.ts`: talk strictly to parameterless `portal_*` RPCs (`require_active_portal_student()` inside Postgres). Zero imports of staff screens or staff queries.
- `staff-account-actions.ts` / `staff-account-queries.ts`: staff management of `student_accounts` (create with 12+ char temp password shown once, disable/enable with global sign-out, reset password).
- `staff-preview-action.ts`: logged read-only `"View as student"` preview reusing the exact same DB payload builders.
- `schemas.ts`: `.strict()` Zod allowlist schemas verified by `tests/rls/stage7-portal-security.test.ts` and `tests/rls/module20d-portal-stats-assistant.test.ts` (expose read-only `studyPath` and per-application `institutionKind`; never expose `visa_notes`, internal notes, sources, agency history, or visa risk warnings).
- `components/`: calm mobile-first shell (bottom bar on phones, sidebar on desktop, language switcher on every page) and the 6 student pages plus login.

## Security
- See `docs/student-space-security.md` for the full threat model and `authenticated` RPC audit.
- File downloads go exclusively through `GET /api/portal/files/[fileId]` (60s signed URL, uniform 404).
- All `/portal` responses set `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow`.
