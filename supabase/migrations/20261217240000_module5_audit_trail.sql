-- Module 5: Append-only audit trail with student_id, masked changes diff, and auth event logging

-- 1. Extend activity_log with student_id and changes, and keep it decoupled from deletions
alter table public.activity_log
  drop constraint if exists activity_log_actor_id_fkey;

alter table public.activity_log
  add column if not exists student_id uuid,
  add column if not exists changes jsonb not null default '{}'::jsonb;

create index if not exists idx_activity_log_student
  on public.activity_log (student_id)
  where student_id is not null;

create index if not exists idx_activity_log_actor_created
  on public.activity_log (actor_id, created_at desc);

create index if not exists idx_activity_log_action
  on public.activity_log (action);

-- 2. Strict append-only enforcement for everyone (including service_role / secret key)
revoke update, delete on table public.activity_log from authenticated, anon;

create or replace function public.prevent_activity_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'activity_log is append-only; updates and deletes are forbidden';
end;
$$;

drop trigger if exists trg_prevent_activity_log_mutation on public.activity_log;
create trigger trg_prevent_activity_log_mutation
  before update or delete on public.activity_log
  for each row execute function public.prevent_activity_log_mutation();

-- 3. Sensitive value masking helper (e.g. passport_number)
create or replace function public.mask_sensitive_text(p_val text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_val is null or btrim(p_val) = '' then null
    when char_length(btrim(p_val)) >= 6 then '••••' || right(btrim(p_val), 2)
    else '••••'
  end;
$$;

-- 4. Update log_activity() allow-list and optional p_student_id
drop function if exists public.log_activity(text, text, uuid, jsonb);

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
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Unauthorized';
  end if;

  if p_action not in (
    'file_download',
    'file_view',
    'export',
    'sign_in',
    'sign_out',
    'password_changed',
    'password_reset'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_entity is null or btrim(p_entity) = '' then
    raise exception 'Entity is required';
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    p_action,
    btrim(p_entity),
    p_entity_id,
    p_student_id,
    '{}'::jsonb,
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_activity(text, text, uuid, jsonb, uuid) from public;
grant execute on function public.log_activity(text, text, uuid, jsonb, uuid) to authenticated;

-- 5. Enhanced logging trigger for core tables with student_id, field-level changes, and masked sensitive fields
create or replace function public.log_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_action text;
  v_entity_id uuid;
  v_student_id uuid;
  v_changes jsonb := '{}'::jsonb;
  v_details jsonb := '{}'::jsonb;
  v_student_name text;
  v_doc_code text;
  v_doc_fr text;
  v_doc_en text;
  v_doc_ar text;
  v_doc_type_id uuid;
  v_change_count integer;
begin
  if tg_table_name = 'students' then
    v_entity_id := coalesce(new.id, old.id);
    v_student_id := v_entity_id;

    if tg_op = 'INSERT' then
      v_action := 'student_created';
      v_student_name := btrim(new.first_name || ' ' || new.last_name);
      v_details := jsonb_build_object(
        'student_name', v_student_name,
        'country_id', new.country_id,
        'level_id', new.level_id,
        'assigned_to', new.assigned_to,
        'status', new.status,
        'registered_on', new.registered_on
      );
    elsif tg_op = 'UPDATE' then
      v_student_name := btrim(new.first_name || ' ' || new.last_name);

      if old.first_name is distinct from new.first_name then
        v_changes := v_changes || jsonb_build_object('first_name', jsonb_build_object('before', old.first_name, 'after', new.first_name));
      end if;
      if old.last_name is distinct from new.last_name then
        v_changes := v_changes || jsonb_build_object('last_name', jsonb_build_object('before', old.last_name, 'after', new.last_name));
      end if;
      if old.name_ar is distinct from new.name_ar then
        v_changes := v_changes || jsonb_build_object('name_ar', jsonb_build_object('before', old.name_ar, 'after', new.name_ar));
      end if;
      if old.phone is distinct from new.phone then
        v_changes := v_changes || jsonb_build_object('phone', jsonb_build_object('before', old.phone, 'after', new.phone));
      end if;
      if old.email is distinct from new.email then
        v_changes := v_changes || jsonb_build_object('email', jsonb_build_object('before', old.email, 'after', new.email));
      end if;
      if old.application_email is distinct from new.application_email then
        v_changes := v_changes || jsonb_build_object('application_email', jsonb_build_object('before', old.application_email, 'after', new.application_email));
      end if;
      if old.address is distinct from new.address then
        v_changes := v_changes || jsonb_build_object('address', jsonb_build_object('before', old.address, 'after', new.address));
      end if;
      if old.passport_number is distinct from new.passport_number then
        v_changes := v_changes || jsonb_build_object(
          'passport_number',
          jsonb_build_object(
            'before', public.mask_sensitive_text(old.passport_number),
            'after', public.mask_sensitive_text(new.passport_number)
          )
        );
      end if;
      if old.passport_expiry is distinct from new.passport_expiry then
        v_changes := v_changes || jsonb_build_object('passport_expiry', jsonb_build_object('before', old.passport_expiry, 'after', new.passport_expiry));
      end if;
      if old.country_id is distinct from new.country_id then
        v_changes := v_changes || jsonb_build_object('country_id', jsonb_build_object('before', old.country_id, 'after', new.country_id));
      end if;
      if old.level_id is distinct from new.level_id then
        v_changes := v_changes || jsonb_build_object('level_id', jsonb_build_object('before', old.level_id, 'after', new.level_id));
      end if;
      if old.status is distinct from new.status then
        v_changes := v_changes || jsonb_build_object('status', jsonb_build_object('before', old.status, 'after', new.status));
      end if;
      if old.registered_on is distinct from new.registered_on then
        v_changes := v_changes || jsonb_build_object('registered_on', jsonb_build_object('before', old.registered_on, 'after', new.registered_on));
      end if;
      if old.note is distinct from new.note then
        v_changes := v_changes || jsonb_build_object('note', jsonb_build_object('before', old.note, 'after', new.note));
      end if;
      if old.assigned_to is distinct from new.assigned_to then
        v_changes := v_changes || jsonb_build_object('assigned_to', jsonb_build_object('before', old.assigned_to, 'after', new.assigned_to));
      end if;

      if v_changes = '{}'::jsonb then
        return new;
      end if;

      select count(*) into v_change_count from jsonb_object_keys(v_changes);

      if old.status is distinct from new.status and new.status = 'archived' then
        v_action := 'student_archived';
      elsif old.status = 'archived' and new.status is distinct from 'archived' then
        v_action := 'student_unarchived';
      elsif old.assigned_to is distinct from new.assigned_to and v_change_count = 1 then
        v_action := 'student_reassigned';
      else
        v_action := 'student_updated';
      end if;

      v_details := jsonb_build_object(
        'student_name', v_student_name,
        'old_status', old.status,
        'new_status', new.status,
        'country_id', new.country_id,
        'level_id', new.level_id,
        'assigned_to', new.assigned_to
      );
    elsif tg_op = 'DELETE' then
      v_action := 'student_deleted';
      v_student_name := btrim(old.first_name || ' ' || old.last_name);
      v_details := jsonb_build_object(
        'student_name', v_student_name,
        'country_id', old.country_id,
        'level_id', old.level_id
      );
    end if;

  elsif tg_table_name = 'student_documents' then
    if tg_op <> 'UPDATE' then
      return coalesce(new, old);
    end if;

    v_entity_id := new.id;
    v_student_id := new.student_id;

    if old.status is distinct from new.status then
      v_changes := v_changes || jsonb_build_object('status', jsonb_build_object('before', old.status, 'after', new.status));
    end if;
    if old.rejection_reason is distinct from new.rejection_reason then
      v_changes := v_changes || jsonb_build_object('rejection_reason', jsonb_build_object('before', old.rejection_reason, 'after', new.rejection_reason));
    end if;
    if old.is_required is distinct from new.is_required then
      v_changes := v_changes || jsonb_build_object('is_required', jsonb_build_object('before', old.is_required, 'after', new.is_required));
    end if;
    if old.needs_translation is distinct from new.needs_translation then
      v_changes := v_changes || jsonb_build_object('needs_translation', jsonb_build_object('before', old.needs_translation, 'after', new.needs_translation));
    end if;

    if v_changes = '{}'::jsonb then
      return new;
    end if;

    select btrim(s.first_name || ' ' || s.last_name)
    into v_student_name
    from public.students s
    where s.id = new.student_id;

    select dt.code, dt.name_fr, dt.name_en, dt.name_ar
    into v_doc_code, v_doc_fr, v_doc_en, v_doc_ar
    from public.document_types dt
    where dt.id = new.document_type_id;

    v_action := case
      when old.status is distinct from new.status then 'document_status_changed'
      else 'document_updated'
    end;

    v_details := jsonb_build_object(
      'student_id', new.student_id,
      'student_name', v_student_name,
      'document_type_id', new.document_type_id,
      'document_code', v_doc_code,
      'document_name_fr', v_doc_fr,
      'document_name_en', v_doc_en,
      'document_name_ar', v_doc_ar,
      'old_status', old.status,
      'new_status', new.status
    );

  elsif tg_table_name = 'document_files' then
    if tg_op = 'INSERT' then
      v_action := 'document_file_uploaded';
      v_entity_id := new.id;
      v_student_id := new.student_id;

      select btrim(s.first_name || ' ' || s.last_name)
      into v_student_name
      from public.students s
      where s.id = new.student_id;

      select sd.document_type_id, dt.code, dt.name_fr, dt.name_en, dt.name_ar
      into v_doc_type_id, v_doc_code, v_doc_fr, v_doc_en, v_doc_ar
      from public.student_documents sd
      join public.document_types dt on dt.id = sd.document_type_id
      where sd.id = new.student_document_id;

      v_details := jsonb_build_object(
        'student_id', new.student_id,
        'student_name', v_student_name,
        'student_document_id', new.student_document_id,
        'document_type_id', v_doc_type_id,
        'document_code', v_doc_code,
        'document_name_fr', v_doc_fr,
        'document_name_en', v_doc_en,
        'document_name_ar', v_doc_ar,
        'kind', new.kind,
        'mime_type', new.mime_type,
        'size', new.size
      );
    elsif tg_op = 'DELETE' then
      v_action := 'document_file_deleted';
      v_entity_id := old.id;
      v_student_id := old.student_id;

      select btrim(s.first_name || ' ' || s.last_name)
      into v_student_name
      from public.students s
      where s.id = old.student_id;

      select sd.document_type_id, dt.code, dt.name_fr, dt.name_en, dt.name_ar
      into v_doc_type_id, v_doc_code, v_doc_fr, v_doc_en, v_doc_ar
      from public.student_documents sd
      join public.document_types dt on dt.id = sd.document_type_id
      where sd.id = old.student_document_id;

      v_details := jsonb_build_object(
        'student_id', old.student_id,
        'student_name', v_student_name,
        'student_document_id', old.student_document_id,
        'document_type_id', v_doc_type_id,
        'document_code', v_doc_code,
        'document_name_fr', v_doc_fr,
        'document_name_en', v_doc_en,
        'document_name_ar', v_doc_ar,
        'kind', old.kind
      );
    else
      return coalesce(new, old);
    end if;

  elsif tg_table_name = 'requirements' then
    v_entity_id := coalesce(new.id, old.id);
    v_student_id := null;
    v_action := 'requirement_' || lower(tg_op);

    if tg_op = 'UPDATE' then
      if old.needs_translation is distinct from new.needs_translation then
        v_changes := jsonb_build_object('needs_translation', jsonb_build_object('before', old.needs_translation, 'after', new.needs_translation));
      end if;
      if v_changes = '{}'::jsonb then
        return new;
      end if;
    end if;

    v_details := jsonb_build_object(
      'country_id', coalesce(new.country_id, old.country_id),
      'level_id', coalesce(new.level_id, old.level_id),
      'document_type_id', coalesce(new.document_type_id, old.document_type_id),
      'needs_translation', coalesce(new.needs_translation, old.needs_translation)
    );

  elsif tg_table_name = 'profiles' then
    v_entity_id := coalesce(new.id, old.id);
    v_student_id := null;

    if tg_op = 'INSERT' then
      v_action := 'staff_created';
      v_details := jsonb_build_object(
        'target_name', new.full_name,
        'role', new.role,
        'is_active', new.is_active
      );
    elsif tg_op = 'UPDATE' then
      if old.full_name is distinct from new.full_name then
        v_changes := v_changes || jsonb_build_object('full_name', jsonb_build_object('before', old.full_name, 'after', new.full_name));
      end if;
      if old.role is distinct from new.role then
        v_changes := v_changes || jsonb_build_object('role', jsonb_build_object('before', old.role, 'after', new.role));
      end if;
      if old.is_active is distinct from new.is_active then
        v_changes := v_changes || jsonb_build_object('is_active', jsonb_build_object('before', old.is_active, 'after', new.is_active));
      end if;
      if old.must_change_password is distinct from new.must_change_password then
        v_changes := v_changes || jsonb_build_object('must_change_password', jsonb_build_object('before', old.must_change_password, 'after', new.must_change_password));
      end if;

      if v_changes = '{}'::jsonb then
        return new;
      end if;

      select count(*) into v_change_count from jsonb_object_keys(v_changes);

      -- complete_password_change() already logs password_changed
      if old.must_change_password = true and new.must_change_password = false and v_change_count = 1 then
        return new;
      elsif old.is_active = true and new.is_active = false then
        v_action := 'staff_disabled';
      elsif old.is_active = false and new.is_active = true then
        v_action := 'staff_enabled';
      else
        v_action := 'staff_updated';
      end if;

      v_details := jsonb_build_object(
        'target_name', new.full_name,
        'role', new.role,
        'is_active', new.is_active
      );
    else
      return coalesce(new, old);
    end if;

  elsif tg_table_name in ('countries', 'levels', 'document_types') then
    v_entity_id := coalesce(new.id, old.id);
    v_student_id := null;
    v_action := tg_table_name || '_' || lower(tg_op);

    if tg_op = 'UPDATE' then
      if old.code is distinct from new.code then
        v_changes := v_changes || jsonb_build_object('code', jsonb_build_object('before', old.code, 'after', new.code));
      end if;
      if old.name_fr is distinct from new.name_fr then
        v_changes := v_changes || jsonb_build_object('name_fr', jsonb_build_object('before', old.name_fr, 'after', new.name_fr));
      end if;
      if old.name_en is distinct from new.name_en then
        v_changes := v_changes || jsonb_build_object('name_en', jsonb_build_object('before', old.name_en, 'after', new.name_en));
      end if;
      if old.name_ar is distinct from new.name_ar then
        v_changes := v_changes || jsonb_build_object('name_ar', jsonb_build_object('before', old.name_ar, 'after', new.name_ar));
      end if;
      if old.is_active is distinct from new.is_active then
        v_changes := v_changes || jsonb_build_object('is_active', jsonb_build_object('before', old.is_active, 'after', new.is_active));
      end if;
      if v_changes = '{}'::jsonb then
        return new;
      end if;
    end if;

    v_details := jsonb_build_object(
      'code', coalesce(new.code, old.code),
      'name_fr', coalesce(new.name_fr, old.name_fr),
      'name_en', coalesce(new.name_en, old.name_en),
      'name_ar', coalesce(new.name_ar, old.name_ar)
    );

  else
    return coalesce(new, old);
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (v_actor, v_action, tg_table_name, v_entity_id, v_student_id, v_changes, v_details);

  return coalesce(new, old);
end;
$$;

-- 6. Dedicated app_settings audit trigger (key text PK, no uuid id column)
create or replace function public.log_app_settings_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_key text := coalesce(new.key, old.key);
  v_is_sensitive boolean := v_key ~* '(secret|password|token|key)';
  v_changes jsonb := '{}'::jsonb;
  v_before jsonb;
  v_after jsonb;
begin
  if tg_op = 'UPDATE' then
    if old.value is not distinct from new.value then
      return new;
    end if;
    v_before := case when v_is_sensitive then to_jsonb('••••'::text) else old.value end;
    v_after := case when v_is_sensitive then to_jsonb('••••'::text) else new.value end;
    v_changes := jsonb_build_object('value', jsonb_build_object('before', v_before, 'after', v_after));
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_actor,
    'setting_' || lower(tg_op),
    'app_settings',
    null,
    null,
    v_changes,
    jsonb_build_object('key', v_key)
  );

  return coalesce(new, old);
end;
$$;

-- Recreate triggers so student_documents captures rejection_reason/flags and config tables are audited
drop trigger if exists trg_log_student_documents on public.student_documents;
create trigger trg_log_student_documents
  after update of status, rejection_reason, is_required, needs_translation on public.student_documents
  for each row execute function public.log_activity_event();

drop trigger if exists trg_log_countries on public.countries;
create trigger trg_log_countries
  after insert or update on public.countries
  for each row execute function public.log_activity_event();

drop trigger if exists trg_log_levels on public.levels;
create trigger trg_log_levels
  after insert or update on public.levels
  for each row execute function public.log_activity_event();

drop trigger if exists trg_log_document_types on public.document_types;
create trigger trg_log_document_types
  after insert or update on public.document_types
  for each row execute function public.log_activity_event();

drop trigger if exists trg_log_app_settings on public.app_settings;
create trigger trg_log_app_settings
  after insert or update or delete on public.app_settings
  for each row execute function public.log_app_settings_event();
