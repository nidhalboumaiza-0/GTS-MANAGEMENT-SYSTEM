-- Fix prevent_deleting_student_document_with_files() so deleting a parent student
-- succeeds when student_documents.student_id cascades before student_files is removed.
create or replace function public.prevent_deleting_student_document_with_files()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Block direct deletion of a document line that has files.
  -- Allow parent student or student_file ON DELETE CASCADE (parent row is already removed).
  if exists (select 1 from public.students s where s.id = old.student_id)
     and exists (select 1 from public.student_files sf where sf.id = old.student_file_id)
     and exists (select 1 from public.document_files df where df.student_document_id = old.id) then
    raise exception 'Cannot delete a student document line that has files';
  end if;
  return old;
end;
$$;

revoke all on function public.prevent_deleting_student_document_with_files() from public, anon, authenticated;
grant execute on function public.prevent_deleting_student_document_with_files() to service_role;
