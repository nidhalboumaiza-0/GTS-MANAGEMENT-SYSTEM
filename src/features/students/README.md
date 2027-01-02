# Students Feature

Manages student registration, editing, `study_path` choice (`university`, `training_center`, `both` — DB trigger enforces `training_center` ↔ `formation_pro`), duplicate detection, All / My students paginated lists, command palette (students, universities, training centres), passport expiry warnings, student checklist summary (`effective_requirements` union for `both`), and admin actions (reassign, archive/unarchive, permanent delete with Storage cleanup).

## Public exports (`index.ts`)
- Views: `GlobalStudentSearch`, `StudentsListView`, `StudentFormView`, `StudentDetailView`
- Actions: `globalStudentSearchAction`, `checkStudentDuplicatesAction`, `createStudentAction`, `updateStudentAction`, `reassignStudentsAction`, `setArchiveStudentAction`, `deleteStudentAction`
- Helpers/types: `getPassportExpiryState`, `getTodayInTunis`, `normalizeStudentPhone`, `normalizeStudentSearchText`, `normalizeStudentPhoneDigits`, student types

## Server queries (`queries.ts`)
Imported directly by Server Components in `src/app/[locale]/(app)/students/`:
- `getStudentFormOptions`, `getStudentsList`, `getStudentDetail`

## Tables & RPCs
- `students` (including generated normalized `search_text` + `pg_trgm` GIN indexes), `student_documents`, `document_files` (cascade + `student-files` Storage cleanup)
- `find_student_duplicates`, `search_students`, `set_student_archive_state`
