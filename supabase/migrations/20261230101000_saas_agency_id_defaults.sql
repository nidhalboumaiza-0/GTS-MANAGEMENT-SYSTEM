-- Set DB defaults for students.agency_id and student_accounts.agency_id so generated
-- TypeScript Insert types keep agency_id optional while BEFORE INSERT triggers + RLS
-- strictly enforce tenant ownership on every insert.

alter table public.students
  alter column agency_id set default public.current_agency_id();

alter table public.student_accounts
  alter column agency_id set default public.current_agency_id();
