# Students Feature

Manages student registration, editing, duplicate detection, All / My students paginated lists, passport expiry warnings, student checklist summary, and admin actions (reassign, archive/unarchive, permanent delete with Storage cleanup).

## Public exports (`index.ts`)
- Views: `StudentsListView`, `StudentFormView`, `StudentDetailView`
- Actions: `checkStudentDuplicatesAction`, `createStudentAction`, `updateStudentAction`, `reassignStudentsAction`, `setArchiveStudentAction`, `deleteStudentAction`
- Helpers/types: `getPassportExpiryState`, `getTodayInTunis`, `normalizeStudentPhone`, student types

## Server queries (`queries.ts`)
Imported directly by Server Components in `src/app/[locale]/(app)/students/`:
- `getStudentFormOptions`, `getStudentsList`, `getStudentDetail`

## Tables & RPCs
- `students`, `student_documents`, `document_files` (cascade + `student-files` Storage cleanup)
- `find_student_duplicates`, `set_student_archive_state`
