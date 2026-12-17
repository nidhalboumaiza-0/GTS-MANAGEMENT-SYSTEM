-- Private Storage bucket student-files (PDF/JPG/PNG only, 10 MB max)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'student-files',
  'student-files',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Helper: validate object path {student_id}/{student_document_id}/{uuid}.{ext}
create or replace function public.is_valid_student_file_path(object_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select object_name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpe?g|png)$';
$$;

create policy student_files_select_active_staff
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'student-files'
    and public.is_active_staff()
    and public.is_valid_student_file_path(name)
  );

create policy student_files_insert_authorized
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'student-files'
    and public.is_valid_student_file_path(name)
    and public.can_edit_student(((storage.foldername(name))[1])::uuid)
    and exists (
      select 1
      from public.student_documents sd
      where sd.id = ((storage.foldername(name))[2])::uuid
        and sd.student_id = ((storage.foldername(name))[1])::uuid
    )
  );

create policy student_files_update_authorized
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'student-files'
    and public.is_valid_student_file_path(name)
    and public.can_edit_student(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'student-files'
    and public.is_valid_student_file_path(name)
    and public.can_edit_student(((storage.foldername(name))[1])::uuid)
    and exists (
      select 1
      from public.student_documents sd
      where sd.id = ((storage.foldername(name))[2])::uuid
        and sd.student_id = ((storage.foldername(name))[1])::uuid
    )
  );

create policy student_files_delete_authorized
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'student-files'
    and public.is_valid_student_file_path(name)
    and public.can_edit_student(((storage.foldername(name))[1])::uuid)
  );
