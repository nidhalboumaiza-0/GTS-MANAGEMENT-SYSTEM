-- Update agency base_requirements based on researched Tunisian student standards
-- (Campus France Tunisia, German Embassy Tunis / uni-assist, Italian Embassy Tunis / Universitaly,
-- Spain BLS, Portugal) plus owner guidance (ID photo always required; degree/transcripts for
-- Master / Engineering / Doctorate).
-- Keeps requirement_list_verifications.verified_at = NULL so the owner sees "À confirmer"
-- and can review/edit any row in /config/requirements.
-- Also extends log_activity allow-list with 'application_decision_confirmed'.

-- 1. Universal base documents (all countries, all levels)
insert into public.base_requirements (document_type_id, level_id, needs_translation, sort_order)
select
  dt.id,
  null,
  false,
  case dt.code
    when 'id_photo' then 4
    when 'baccalaureate_transcript' then 5
    when 'birth_certificate' then 6
    when 'cv' then 7
    when 'motivation_letter' then 8
    else 99
  end
from public.document_types dt
where dt.code in (
  'id_photo',
  'baccalaureate_transcript',
  'birth_certificate',
  'cv',
  'motivation_letter'
)
  and dt.is_active = true
on conflict (document_type_id, level_id) do nothing;

-- 2. Level-scoped base documents (Master, Engineering, Doctorate)
insert into public.base_requirements (document_type_id, level_id, needs_translation, sort_order)
select
  dt.id,
  l.id,
  false,
  v.sort_order
from (
  values
    ('licence_diploma', 'master', 10),
    ('licence_transcript', 'master', 11),
    ('academic_transcript', 'ingenieur', 12),
    ('master_diploma', 'doctorat', 13),
    ('master_transcript', 'doctorat', 14)
) as v(doc_code, level_code, sort_order)
join public.document_types dt on dt.code = v.doc_code and dt.is_active = true
join public.levels l on l.code = v.level_code and l.is_active = true
on conflict (document_type_id, level_id) do nothing;

-- Keep base list explicitly marked unverified ("À confirmer") for owner review
insert into public.requirement_list_verifications (list_kind, verified_at, verified_by, edited_by_human)
values ('base', null, null, false)
on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id) do nothing;

-- 3. Extend log_activity allow-list to include application_decision_confirmed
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
    'pdf_form_uploaded', 'pdf_form_mapped', 'pdf_form_filled', 'pdf_form_saved', 'pdf_form_deleted',
    'application_decision_confirmed'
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
