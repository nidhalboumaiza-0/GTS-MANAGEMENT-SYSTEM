# Applications & Fees Feature

Manages student university and training-centre applications, cascading catalog selection (adapted to `students.study_path`: `university`, `training_center`, or `both`), inline university/centre/program creation, sent documents tracking, agency fee payments with Storage receipts, student reimbursement payments, per-currency balances, suggested institutions, mandatory visa/non-EU risk warnings (`acknowledgedVisaRisk`, logged as `application_visa_risk_acknowledged`), and Explorer agency history.

## Public Entry Points
- `index.ts` — exports `StudentApplicationsTab`, `StartApplicationButton`, `UniversityAgencyHistoryPanel`, `ApplicationStatusBadge`, currency & cascade helpers, and types.
- `queries.ts` (`server-only`) — exports `getStudentApplicationsData`, `getUniversityAgencyHistory`, `getStartApplicationStudents`.

## Tables & Storage
- Tables: `applications`, `application_documents`, `application_fees`, `student_payments`
- Storage bucket: `student-files` at `{student_id}/fees/{application_fee_id}/{uuid}.{ext}` (private, 10 MB limit, PDF/JPG/PNG only).
