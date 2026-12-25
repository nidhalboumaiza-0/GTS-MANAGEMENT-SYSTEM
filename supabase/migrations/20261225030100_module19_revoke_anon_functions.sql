-- B9: Revoke default PUBLIC/anon EXECUTE privilege on internal/helper functions in public schema.
-- Not applied to dev cloud database yet; ready for production deployment.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        '_dashboard_core_payload',
        '_match_filtered_student',
        'can_edit_student',
        'can_read_student_bucket_object',
        'can_write_student_bucket_object',
        'get_passport_warning_months',
        'is_active_staff',
        'is_admin',
        'is_sensitive_document_type',
        'is_valid_fee_receipt_path',
        'is_valid_student_file_path',
        'is_valid_student_form_path',
        'is_valid_student_photo_path',
        'mask_sensitive_text'
      )
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $$;
