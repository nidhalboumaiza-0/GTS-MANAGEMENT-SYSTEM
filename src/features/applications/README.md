# Applications & Fees Feature

Manages student university applications, cascading catalog selection, inline university/program creation, sent documents tracking, agency fee payments with Storage receipts, student reimbursement payments, per-currency balances, suggested universities, and University Explorer agency history.

## Public Entry Points
- `index.ts` — exports `StudentApplicationsTab`, `StartApplicationButton`, `UniversityAgencyHistoryPanel`, `ApplicationStatusBadge`, currency & cascade helpers, and types.
- `queries.ts` (`server-only`) — exports `getStudentApplicationsData`, `getUniversityAgencyHistory`, `getStartApplicationStudents`.

## Tables & Storage
- Tables: `applications`, `application_documents`, `application_fees`, `student_payments`
- Storage bucket: `student-files` at `{student_id}/fees/{application_fee_id}/{uuid}.{ext}` (private, 10 MB limit, PDF/JPG/PNG only).
