# Documents Feature

Manages student dossier checklists, direct-to-Storage signed uploads, separate original/translation files, short-lived signed previews and downloads, status transitions (Rule 6), and audit logging (`log_activity`).

## Public Entry Points
- `index.ts` — exports `DocumentChecklist` and checklist/upload types, helpers, and Server Actions.
- `queries.ts` (`server-only`) — exports `getStudentChecklist(locale, studentId)` for Server Components.

## Tables & Storage
- Tables: `student_documents`, `document_files`
- Bucket: `student-files` (`{student_id}/{student_document_id}/{uuid}.{ext}`, private, 10 MB limit, PDF/JPG/PNG only)

## iPhone HEIC & Image Compression Behaviour
- All file and camera inputs use `accept="image/jpeg,image/png,application/pdf"` so iOS Safari automatically converts camera/library HEIC photos to JPEG before handing the `File` to the browser.
- Any `.heic` or `.heif` file still dropped into the upload zone (for example from Windows Explorer) is rejected in the browser with a localized message (`heicNotSupported`) and never uploaded to Storage.
- Large JPG/PNG files are resized/re-encoded to JPEG via native HTML5 `<canvas>` before upload and validated against the 10 MB ceiling.
