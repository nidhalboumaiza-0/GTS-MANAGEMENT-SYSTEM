# Module 8 Report — Documents and Checklist

## 1. Summary
Implemented document checklists, browser-direct signed uploads, short-lived signed preview/download links, separate original/translation file tracking, Rule 6 server-enforced status transitions, and audit logging on the student file page:
- **Modular checklist (`src/features/documents/`):** Built `<DocumentChecklist>` so it accepts any dossier title/status and arbitrary checklist items (ready for Module 8D visa/scholarship files without assuming one file per student), shows overall progress (`validated/required`), missing-document callout, status badges (icon + text), rejection reasons, `"since"` dates (`status_changed_at`), and status grouping (`missing`, `rejected`, `to_translate`, `received`, `translated`, `validated`).
- **Browser upload & image handling:** Direct signed uploads (`createSignedUploadUrl` + `XMLHttpRequest` `PUT` with progress bar) to `{student_id}/{student_document_id}/{uuid}.{ext}` for drag-and-drop multi-file batches, one-click `"Upload"`, and mobile `"Take a photo"` (`capture="environment"`). File/camera inputs use `accept="image/jpeg,image/png,application/pdf"` so iOS Safari converts HEIC to JPEG automatically; any `.heic`/`.heif` dropped directly is rejected client-side (`heicNotSupported`), and large JPG/PNG images are compressed via native HTML5 `<canvas>`.
- **Lifecycle & audit trail:** Separate **Original** and **Translation** file sections; short-lived signed preview (images/PDF) and download logged through `log_activity('file_view' | 'file_download')`; upload-first safe replacement and confirmed removal; automatic status transitions on upload (`missing`/`rejected` -> `received`, `to_translate` -> `translated`) plus one-click **Validate**, **Needs translation**, and **Reject** (with required reason) backed by existing database triggers.

## 2. Files Created, Changed, or Deleted & Migrations Added
- **Migrations:** Added `supabase/migrations/20261218000100_document_files_original_name.sql` (`document_files.original_name` to save and display the uploaded filename and use it for previews/downloads) and regenerated `src/lib/supabase/database.types.ts`.
- **Created in `src/features/documents/`:** `types.ts`, `schemas.ts`, `client-image.ts`, `signed-upload.ts`, `queries.ts`, `action-helpers.ts`, `actions.ts`, `index.ts`, and `components/`: `checklist-sections.tsx`, `document-checklist.tsx`, `document-checklist-item-card.tsx`, `document-dialogs.tsx`, `document-file-list.tsx`, `document-status-actions.tsx`, `document-upload-controls.tsx`, `use-checklist-actions.ts`, `use-document-upload.ts`.
- **Modified:** `src/features/documents/README.md`, `src/app/[locale]/(app)/students/[id]/page.tsx`, `src/features/students/components/student-detail-view.tsx`, `src/features/students/queries.ts`, `src/features/students/types.ts`, `src/features/students/index.ts`, `src/features/activity/constants.ts`, `src/features/activity/format-activity.ts`, `messages/fr.json`, `messages/en.json`, `messages/ar.json`.
- **Deleted:** `src/features/students/components/student-checklist-summary.tsx` (replaced by `<DocumentChecklist>`).
- **Tests & harness:** Created `tests/unit/documents-helpers.test.ts`, `tests/rls/documents-module8.test.ts`, `tests/e2e/documents-checklist.spec.ts`; updated `tests/e2e/students-management.spec.ts` (scoped read-only assertion to `#main-content` and `Diplôme de Licence` heading), `vitest.config.mts` (`fileParallelism: false` to prevent parallel auth-burst rate limits), and `tests/rls/rls-test-helpers.ts` (cleanup + retry on `signInWithPassword` rate limits).
- **Files over 250 lines (`SPEC.md` A12):** `src/lib/supabase/database.types.ts` (411 lines, generated) and `src/styles/tokens.css` (347 lines, design tokens). Zero hand-authored `.ts` or `.tsx` files in `src/` or `tests/` exceed 250 lines.

## 3. Commands Run & Observed Results
All commands ran after the final edit to source and test files:
- `npm run lint` (`eslint --max-warnings 0`): exited `0` (`0` errors, `0` warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`): exited `0`.
- `npm run test` (`vitest run`): exited `0` (`13` test files, `37` tests passed).
- `npm run build` (`next build`): exited `0` (`45/45` static pages generated).
- `npm run test:e2e` (`playwright test`): exited `0` (`5` Playwright specs passed in `38.2s`: `first-login-password`, `config-management`, `staff-audit`, `students-management`, `documents-checklist`).

## 4. "Done When" Checklist
- **Download link stops working after expiry:** Done — verified in `tests/rls/documents-module8.test.ts` (`createSignedUrl(path, 1)` returns HTTP `200` immediately and `res.ok === false` after `2.2s`).
- **Document needing translation cannot be validated without translation file:** Done — verified in `tests/rls/documents-module8.test.ts` (DB update fails until translation exists), `tests/unit/documents-helpers.test.ts`, and `tests/e2e/documents-checklist.spec.ts` (`Valider` stays unavailable until translation PDF is uploaded and status becomes `Traduit`).
- **Rejected document reopens a completed file:** Done — verified in `tests/rls/documents-module8.test.ts` and `tests/e2e/documents-checklist.spec.ts` (all 4 docs validated -> `Complet`; rejecting Passport with `"Scan flou"` moves status to `Rejeté` and reopens file to `Ouvert`).
- **Uploading from a phone-size screen works:** Done — verified in `tests/e2e/documents-checklist.spec.ts` at `390x844` viewport (HEIC rejection banner, PDF + PNG multi-file upload, preview modal, download, remove confirmation, validation, rejection, and admin History verification).
- **Lint (zero warnings), typecheck, test, build, test:e2e pass; no file over 300 lines:** Done — all commands exited `0`; max `.ts`/`.tsx` hand-authored length <= 250 lines.

## 5. Skills Used
- **`ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/`):** Read `SKILL.md`; ran `python .agents/skills/ui-ux-pro-max/scripts/search.py "file upload dropzone progress preview" --domain ux -n 5` and `python .agents/skills/ui-ux-pro-max/scripts/search.py "checklist status badges mobile action" --domain ux -n 5` to guide upload progress feedback, status badges paired with icons, mobile-first touch targets, and stable modal/alert layout.

## 6. Differences from the SPEC & Decisions Taken
- **No HEIC decoder npm dependency added (per user approval):** File/camera inputs use `accept="image/jpeg,image/png,application/pdf"` for automatic iOS Safari conversion, and direct `.heic`/`.heif` uploads are rejected client-side (`heicNotSupported`).
- **Checklist group ordering:** Grouped non-empty sections in order `missing` -> `rejected` -> `to_translate` -> `received` -> `translated` -> `validated` so rejected items needing re-upload stay visible immediately after missing items.
- **Student History visibility:** Kept the `History` tab admin-only on `/students/[id]` to match `docs/SPEC.md` A2 and `activity_log` RLS (`is_admin()`).

## 7. Problems, Known Limits & Open Questions
- Note: Existing uncommitted changes in `docs/SPEC.md` were present before Module 8 and left untouched outside this commit.

## 8. Manual Steps Required
- None for Module 8 (`20261218000100_document_files_original_name.sql` is already applied to the development project).

## 9. How to Test It Yourself
1. Start `npm run dev` and sign in as an **employee** at `/fr/login`.
2. Open one of your students (e.g. France + Master).
3. On a missing document, try dragging a `.heic` file -> confirm the browser alert rejects it without uploading; then click **Téléverser** (or **Prendre une photo** on mobile) and upload a PDF and PNG -> status turns **Reçu** automatically under **Fichiers originaux**.
4. Test **Aperçu**, **Télécharger**, **Remplacer**, and **Supprimer** (confirmation modal).
5. On a document requiring translation, click **À traduire**, upload a translation file (**Traduit**), then **Valider**. Once all required docs are validated, confirm the file becomes **Complet**, then click **Refuser** on one document with a reason -> confirm the file reopens to **Ouvert**.
6. Sign in as **admin** and check `?tab=history` to see uploads, previews, downloads, removals, and status transitions.
