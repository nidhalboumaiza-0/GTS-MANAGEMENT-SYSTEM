# Visa & Scholarships Feature

Manages Tunisian student visa guides, international & MESRS scholarships, student secondary files (`visa`, `scholarship`), one-click document reuse across files, and Explorer visa/scholarship pages.

## Public API (`index.ts`)
- Actions: `createVisaFileAction`, `createScholarshipFileAction`, `deleteStudentFileAction`, `reportVisaScholarshipOutdatedAction`
- Helpers: `filterScholarshipsForStudent`, `runVisaScholarshipImport`
- Components: `StudentVisaTab`, `StudentScholarshipsTab`, `ExplorerVisaView`, `ExplorerScholarshipsPanel`

## Database Tables
- `visa_types`, `visa_requirements`, `scholarships`, `scholarship_requirements`, `visa_scholarship_reports`, `student_files`
