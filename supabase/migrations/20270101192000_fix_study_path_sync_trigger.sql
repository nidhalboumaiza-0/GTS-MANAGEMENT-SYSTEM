-- Include study_path in trg_sync_student_checklist so switching between
-- university / training_center / both syncs student_documents safely.
drop trigger if exists trg_sync_student_checklist on public.students;
create trigger trg_sync_student_checklist
  after insert or update of country_id, level_id, study_path on public.students
  for each row execute function public.sync_student_checklist_from_student();
