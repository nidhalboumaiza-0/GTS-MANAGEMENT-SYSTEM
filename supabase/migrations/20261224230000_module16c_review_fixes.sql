-- Module 16C review fixes: mapping status/error on pdf_form_templates + pdf_form_deleted audit action

alter table public.pdf_form_templates
  add column if not exists mapping_status text not null default 'pending'
    check (mapping_status in ('pending', 'ready', 'failed', 'to_check')),
  add column if not exists mapping_error text,
  add column if not exists mapping_edited_by_human boolean not null default false;

update public.pdf_form_templates
set mapping_status = case
  when jsonb_typeof(mapping) = 'array' and jsonb_array_length(mapping) > 0 then 'ready'
  else 'pending'
end
where mapping_status = 'pending';

-- Extend log_activity allow-list to include pdf_form_deleted (preserving all existing actions)
create or replace function public.log_activity(
  p_action text,
  p_entity text,
  p_entity_id uuid default null,
  p_details jsonb default '{}'::jsonb,
  p_student_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not (select public.is_active_staff()) then
    raise exception 'Forbidden';
  end if;

  if p_action not in (
    'file_download', 'file_view', 'fee_receipt_view', 'fee_receipt_download', 'export',
    'sign_in', 'sign_out', 'password_changed', 'password_reset',
    'university_import', 'university_merge',
    'document_file_reused', 'document_year_added', 'visa_scholarship_reported',
    'student_photo_added', 'student_photo_updated', 'student_photo_deleted',
    'ai_budget_warning_80', 'ai_budget_paused_100', 'ai_budget_resumed',
    'email_assigned', 'email_sync_run', 'email_retention_pruned', 'email_attachment_viewed',
    'email_ai_undone', 'email_ai_accepted', 'email_ai_dismissed',
    'student_task_created', 'student_task_completed', 'student_task_reopened', 'student_task_deleted',
    'catalog_contact_added', 'catalog_contact_updated', 'catalog_contact_deactivated',
    'catalog_suggestion_accepted', 'catalog_suggestion_refused',
    'identity_updated', 'identity_ai_read',
    'pdf_form_uploaded', 'pdf_form_mapped', 'pdf_form_filled', 'pdf_form_saved', 'pdf_form_deleted'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_action in (
    'university_import', 'university_merge', 'ai_budget_resumed',
    'email_assigned', 'email_sync_run', 'email_retention_pruned',
    'catalog_contact_added', 'catalog_contact_updated', 'catalog_contact_deactivated',
    'catalog_suggestion_accepted', 'catalog_suggestion_refused'
  ) and not (select public.is_admin()) then
    raise exception 'Only admins can log %', p_action;
  end if;

  if p_entity is null or btrim(p_entity) = '' then
    raise exception 'Entity is required';
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (v_uid, p_action, btrim(p_entity), p_entity_id, p_student_id, '{}'::jsonb, coalesce(p_details, '{}'::jsonb));
end;
$$;

revoke all on function public.log_activity(text, text, uuid, jsonb, uuid) from public;
grant execute on function public.log_activity(text, text, uuid, jsonb, uuid) to authenticated;
