-- Save uploaded original filename on document_files (displayed in UI and used for signed downloads)
alter table public.document_files
  add column if not exists original_name text;

alter table public.document_files
  drop constraint if exists document_files_original_name_length;

alter table public.document_files
  add constraint document_files_original_name_length
  check (
    original_name is null
    or (char_length(btrim(original_name)) > 0 and char_length(original_name) <= 255)
  );
