-- Student portal uploads (missing & rejected non-sensitive documents)
-- + instant notifications to BOTH the assigned employee and active agency director(s)
-- + agency-scoped portal settings helpers for multi-tenant isolation.

-- 1. Allow student-uploaded files in public.document_files without putting students in public.profiles
alter table public.document_files
  alter column uploaded_by drop not null;

alter table public.document_files
  add column if not exists uploaded_by_student_id uuid references public.students(id) on delete cascade;

create index if not exists document_files_uploaded_by_student_id_idx
  on public.document_files (uploaded_by_student_id)
  where uploaded_by_student_id is not null;

alter table public.document_files
  drop constraint if exists document_files_uploader_check;

alter table public.document_files
  add constraint document_files_uploader_check
  check (uploaded_by is not null or uploaded_by_student_id is not null);

-- 2. Add 'student_document_uploaded' notification type
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in (
    'email_auto_applied',
    'email_to_check',
    'documents_requested',
    'deadline_3d',
    'deadline_1d',
    'ai_budget_80',
    'ai_paused_100',
    'daily_digest',
    'role_changed',
    'student_document_uploaded'
  )
);

-- 3. Agency-scoped portal setting helpers (multi-tenant safe)
create or replace function public._portal_bool_setting_for_agency(p_agency_id uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when jsonb_typeof(value) = 'boolean' then value::boolean
      when jsonb_typeof(value) = 'string' then lower(btrim(value #>> '{}')) = 'true'
      else false
    end
    from public.app_settings
    where key = p_key
      and agency_id = p_agency_id
    limit 1
  ), false);
$$;

revoke all on function public._portal_bool_setting_for_agency(uuid, text) from public, anon, authenticated;
grant execute on function public._portal_bool_setting_for_agency(uuid, text) to service_role;

create or replace function public._portal_text_setting_for_agency(p_agency_id uuid, p_key text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when jsonb_typeof(value) = 'string' then btrim(value #>> '{}')
      else ''
    end
    from public.app_settings
    where key = p_key
      and agency_id = p_agency_id
    limit 1
  ), '');
$$;

revoke all on function public._portal_text_setting_for_agency(uuid, text) from public, anon, authenticated;
grant execute on function public._portal_text_setting_for_agency(uuid, text) to service_role;

-- 4. Update require_active_portal_student to check the student's OWN agency setting
create or replace function public.require_active_portal_student(p_allow_must_change boolean default false)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_acc public.student_accounts%rowtype;
  v_status public.student_file_status;
  v_agency_id uuid;
begin
  if v_uid is null then
    raise exception 'Portal unauthorized';
  end if;
  if exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Portal forbidden for staff';
  end if;

  select * into v_acc from public.student_accounts where user_id = v_uid;
  if not found or not v_acc.is_active then
    raise exception 'Portal account inactive';
  end if;
  if v_acc.must_change_password and not p_allow_must_change then
    raise exception 'Password change required';
  end if;

  select status, agency_id into v_status, v_agency_id from public.students where id = v_acc.student_id;
  if not found or v_status = 'archived' then
    raise exception 'Student archived or missing';
  end if;
  if not public._portal_bool_setting_for_agency(v_agency_id, 'student_portal_enabled') then
    raise exception 'Portal disabled';
  end if;

  return v_acc.student_id;
end;
$$;

revoke all on function public.require_active_portal_student(boolean) from public, anon, authenticated;
grant execute on function public.require_active_portal_student(boolean) to service_role;

-- 5. Update _build_portal_documents_payload to expose document id, canUpload, and uploadedByStudent
create or replace function public._build_portal_documents_payload(p_student_id uuid, p_allow_files boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'allowFiles', p_allow_files,
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sd.id,
        'code', dt.code,
        'nameFr', dt.name_fr,
        'nameEn', dt.name_en,
        'nameAr', dt.name_ar,
        'fileKind', sf.kind,
        'status', sd.status,
        'isRequired', sd.is_required,
        'needsTranslation', sd.needs_translation,
        'yearLabel', sd.year_label,
        'canUpload', (p_allow_files and sd.status in ('missing', 'rejected')),
        'rejectionReason', case when sd.status = 'rejected' and sd.rejection_visible_to_student then sd.rejection_reason else null end,
        'files', case when p_allow_files then coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', df.id,
            'kind', df.kind,
            'originalName', df.original_name,
            'mimeType', df.mime_type,
            'size', df.size,
            'uploadedByStudent', (df.uploaded_by_student_id is not null),
            'createdAt', df.created_at
          ) order by df.created_at desc)
          from public.document_files df
          where df.student_document_id = sd.id
        ), '[]'::jsonb) else '[]'::jsonb end
      ) order by case sd.status when 'rejected' then 0 when 'missing' then 1 when 'to_translate' then 2 when 'received' then 3 when 'translated' then 4 else 5 end, dt.sort_order)
      from public.student_documents sd
      join public.student_files sf on sf.id = sd.student_file_id
      join public.document_types dt on dt.id = sd.document_type_id
      where sd.student_id = p_student_id
        and sd.excluded_at is null
        and dt.is_sensitive = false
    ), '[]'::jsonb)
  );
$$;

revoke all on function public._build_portal_documents_payload(uuid, boolean) from public, anon, authenticated;
grant execute on function public._build_portal_documents_payload(uuid, boolean) to service_role;

-- 6. Prepare upload (service_role only, strict ownership & allowlist checks)
create or replace function public.portal_prepare_document_upload(
  p_user_id uuid,
  p_student_document_id uuid,
  p_mime_type text,
  p_size integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_acc public.student_accounts%rowtype;
  v_student record;
  v_doc record;
begin
  if p_user_id is null or p_student_document_id is null then
    return null;
  end if;
  if p_mime_type not in ('application/pdf', 'image/jpeg', 'image/png') then
    return null;
  end if;
  if p_size is null or p_size <= 0 or p_size > 10485760 then
    return null;
  end if;
  if exists (select 1 from public.profiles where id = p_user_id) then
    return null;
  end if;

  select * into v_acc from public.student_accounts where user_id = p_user_id;
  if not found or not v_acc.is_active or v_acc.must_change_password then
    return null;
  end if;

  select id, agency_id, status into v_student
  from public.students
  where id = v_acc.student_id;
  if not found or v_student.status = 'archived' then
    return null;
  end if;
  if not public._portal_bool_setting_for_agency(v_student.agency_id, 'student_portal_enabled') then
    return null;
  end if;
  if not public._portal_bool_setting_for_agency(v_student.agency_id, 'student_portal_allow_files') then
    return null;
  end if;

  select sd.id, sd.status, dt.is_sensitive, sd.excluded_at
  into v_doc
  from public.student_documents sd
  join public.document_types dt on dt.id = sd.document_type_id
  where sd.id = p_student_document_id
    and sd.student_id = v_student.id;
  if not found or v_doc.excluded_at is not null or v_doc.is_sensitive then
    return null;
  end if;
  if v_doc.status not in ('missing', 'rejected') then
    return null;
  end if;

  return jsonb_build_object(
    'studentId', v_student.id,
    'agencyId', v_student.agency_id,
    'documentId', v_doc.id
  );
end;
$$;

revoke all on function public.portal_prepare_document_upload(uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.portal_prepare_document_upload(uuid, uuid, text, integer) to service_role;

-- 7. Complete upload atomically: insert file, move status to 'received', notify employee + agency director(s)
create or replace function public.portal_complete_document_upload(
  p_user_id uuid,
  p_student_document_id uuid,
  p_storage_path text,
  p_original_name text,
  p_mime_type text,
  p_size integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_acc public.student_accounts%rowtype;
  v_student record;
  v_doc record;
  v_file_id uuid;
  v_expected_prefix text;
  v_file_kind_label text;
  v_clean_name text;
  v_title text;
  v_body text;
  v_recipient uuid;
  v_notified integer := 0;
begin
  if p_user_id is null or p_student_document_id is null or p_storage_path is null then
    return null;
  end if;
  if p_mime_type not in ('application/pdf', 'image/jpeg', 'image/png') then
    return null;
  end if;
  if p_size is null or p_size <= 0 or p_size > 10485760 then
    return null;
  end if;
  if exists (select 1 from public.profiles where id = p_user_id) then
    return null;
  end if;

  select * into v_acc from public.student_accounts where user_id = p_user_id;
  if not found or not v_acc.is_active or v_acc.must_change_password then
    return null;
  end if;

  select id, agency_id, status, first_name, last_name, assigned_to into v_student
  from public.students
  where id = v_acc.student_id;
  if not found or v_student.status = 'archived' then
    return null;
  end if;
  if not public._portal_bool_setting_for_agency(v_student.agency_id, 'student_portal_enabled') then
    return null;
  end if;
  if not public._portal_bool_setting_for_agency(v_student.agency_id, 'student_portal_allow_files') then
    return null;
  end if;

  v_expected_prefix := v_student.id::text || '/' || p_student_document_id::text || '/';
  if left(p_storage_path, char_length(v_expected_prefix)) <> v_expected_prefix then
    return null;
  end if;

  select sd.id, sd.status, sd.excluded_at, dt.is_sensitive, dt.name_fr, sf.kind as file_kind
  into v_doc
  from public.student_documents sd
  join public.student_files sf on sf.id = sd.student_file_id
  join public.document_types dt on dt.id = sd.document_type_id
  where sd.id = p_student_document_id
    and sd.student_id = v_student.id
  for update of sd;
  if not found or v_doc.excluded_at is not null or v_doc.is_sensitive then
    return null;
  end if;
  if v_doc.status not in ('missing', 'rejected') then
    return null;
  end if;

  v_clean_name := left(coalesce(nullif(btrim(p_original_name), ''), 'document'), 180);

  insert into public.document_files (
    student_document_id, student_id, kind, storage_path, original_name, mime_type, size, uploaded_by, uploaded_by_student_id
  ) values (
    v_doc.id, v_student.id, 'original', p_storage_path, v_clean_name, p_mime_type, p_size, null, v_student.id
  )
  returning id into v_file_id;

  update public.student_documents
  set status = 'received',
      rejection_reason = null,
      rejection_visible_to_student = false
  where id = v_doc.id;

  v_file_kind_label := case v_doc.file_kind
    when 'visa' then 'Visa'
    when 'scholarship' then 'Bourse'
    else 'Dossier'
  end;
  v_title := left('Document envoyé par l''étudiant : ' || v_student.first_name || ' ' || v_student.last_name || ' — ' || v_doc.name_fr, 290);
  v_body := left(v_student.first_name || ' ' || v_student.last_name || ' a envoyé « ' || v_doc.name_fr || ' » (' || v_file_kind_label || '). Prêt à vérifier.', 500);

  for v_recipient in
    select distinct p.id
    from public.profiles p
    where p.agency_id = v_student.agency_id
      and p.is_active = true
      and (p.role = 'admin' or p.id = v_student.assigned_to)
  loop
    insert into public.notifications (
      user_id, agency_id, student_id, type, title, body, link, is_important, dedupe_key
    ) values (
      v_recipient,
      v_student.agency_id,
      v_student.id,
      'student_document_uploaded',
      v_title,
      v_body,
      '/students/' || v_student.id::text,
      true,
      'student_upload:' || v_file_id::text || ':' || v_recipient::text
    )
    on conflict (user_id, dedupe_key) do nothing;
    v_notified := v_notified + 1;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'fileId', v_file_id,
    'notifiedCount', v_notified
  );
end;
$$;

revoke all on function public.portal_complete_document_upload(uuid, uuid, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.portal_complete_document_upload(uuid, uuid, text, text, text, integer) to service_role;

-- 8. Agency-scope portal_get_session() and portal_get_documents()
create or replace function public.portal_get_session()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student_id uuid;
  v_agency_id uuid;
  v_first_name text;
  v_must_change boolean;
begin
  v_student_id := public.require_active_portal_student(true);
  select first_name, agency_id into v_first_name, v_agency_id from public.students where id = v_student_id;
  select must_change_password into v_must_change from public.student_accounts where user_id = (select auth.uid());
  return jsonb_build_object(
    'firstName', v_first_name,
    'mustChangePassword', v_must_change,
    'allowFiles', public._portal_bool_setting_for_agency(v_agency_id, 'student_portal_allow_files'),
    'allowPayments', public._portal_bool_setting_for_agency(v_agency_id, 'student_portal_allow_payments'),
    'agencyContactText', public._portal_text_setting_for_agency(v_agency_id, 'student_portal_contact_text')
  );
end;
$$;

create or replace function public.portal_get_documents()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student_id uuid;
  v_agency_id uuid;
begin
  v_student_id := public.require_active_portal_student(false);
  select agency_id into v_agency_id from public.students where id = v_student_id;
  return public._build_portal_documents_payload(
    v_student_id,
    public._portal_bool_setting_for_agency(v_agency_id, 'student_portal_allow_files')
  );
end;
$$;

revoke all on function public.portal_get_session() from public, anon;
revoke all on function public.portal_get_documents() from public, anon;
grant execute on function public.portal_get_session() to authenticated;
grant execute on function public.portal_get_documents() to authenticated;
