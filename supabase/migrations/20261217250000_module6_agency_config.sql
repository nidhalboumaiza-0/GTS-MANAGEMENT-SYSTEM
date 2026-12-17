-- Module 6: Agency configuration
-- 1. Add sort_order to document_types (for ordered management)
-- 2. Seed Germany (de), Portugal (pt), Engineering (ingenieur), and Doctorate (doctorat)
-- 3. Audit sort_order updates + consolidate bulk copy_requirements activity logging
-- 4. Transactional save_country_level_requirements and copy_requirements RPCs

-- 1. Document types ordering
alter table public.document_types
  add column if not exists sort_order integer not null default 0;

create index if not exists idx_countries_sort_order on public.countries (sort_order, name_en);
create index if not exists idx_levels_sort_order on public.levels (sort_order, name_en);
create index if not exists idx_document_types_sort_order on public.document_types (sort_order, name_en);

update public.document_types
set sort_order = case code
  when 'baccalaureate' then 1
  when 'id_card' then 2
  when 'passport' then 3
  when 'licence_diploma' then 4
  else sort_order
end
where sort_order = 0
  and code in ('baccalaureate', 'id_card', 'passport', 'licence_diploma');

-- 2. Ensure the agency's 7 countries and 4 levels exist (idempotent)
insert into public.countries (code, name_fr, name_en, name_ar, is_active, sort_order)
values
  ('de', 'Allemagne', 'Germany', 'ألمانيا', true, 6),
  ('pt', 'Portugal', 'Portugal', 'البرتغال', true, 7)
on conflict (code) do nothing;

insert into public.levels (code, name_fr, name_en, name_ar, is_active, sort_order)
values
  ('ingenieur', 'Ingénieur', 'Engineering', 'هندسة', true, 3),
  ('doctorat', 'Doctorat', 'Doctorate', 'دكتوراه', true, 4)
on conflict (code) do nothing;

-- 3. Audit sort_order on config tables and suppress per-row requirement spam during bulk copy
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
    if coalesce(current_setting('app.bulk_requirement_copy', true), '') = 'on' then
      return coalesce(new, old);
    end if;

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
      if old.sort_order is distinct from new.sort_order then
        v_changes := v_changes || jsonb_build_object('sort_order', jsonb_build_object('before', old.sort_order, 'after', new.sort_order));
      end if;
      if v_changes = '{}'::jsonb then
        return new;
      end if;
    end if;

    v_details := jsonb_build_object(
      'code', coalesce(new.code, old.code),
      'name_fr', coalesce(new.name_fr, old.name_fr),
      'name_en', coalesce(new.name_en, old.name_en),
      'name_ar', coalesce(new.name_ar, old.name_ar),
      'sort_order', coalesce(new.sort_order, old.sort_order)
    );

  else
    return coalesce(new, old);
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (v_actor, v_action, tg_table_name, v_entity_id, v_student_id, v_changes, v_details);

  return coalesce(new, old);
end;
$$;

-- 4. Atomic matrix save for one (country, level)
create or replace function public.save_country_level_requirements(
  p_country_id uuid,
  p_level_id uuid,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_open_students integer := 0;
  v_added integer := 0;
  v_updated integer := 0;
  v_removed integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  if not exists (select 1 from public.countries where id = p_country_id) then
    raise exception 'Invalid country_id';
  end if;

  if not exists (select 1 from public.levels where id = p_level_id) then
    raise exception 'Invalid level_id';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'p_items must be a JSON array';
  end if;

  select count(*) into v_open_students
  from public.students s
  where s.country_id = p_country_id
    and s.level_id = p_level_id
    and s.status = 'open';

  with desired as (
    select
      (item ->> 'document_type_id')::uuid as document_type_id,
      coalesce((item ->> 'needs_translation')::boolean, false) as needs_translation
    from jsonb_array_elements(p_items) as item
  ),
  deleted as (
    delete from public.requirements r
    where r.country_id = p_country_id
      and r.level_id = p_level_id
      and not exists (
        select 1 from desired d where d.document_type_id = r.document_type_id
      )
    returning r.id
  ),
  updated_rows as (
    update public.requirements r
    set needs_translation = d.needs_translation,
        updated_at = now()
    from desired d
    where r.country_id = p_country_id
      and r.level_id = p_level_id
      and r.document_type_id = d.document_type_id
      and r.needs_translation is distinct from d.needs_translation
    returning r.id
  ),
  inserted_rows as (
    insert into public.requirements (country_id, level_id, document_type_id, needs_translation)
    select p_country_id, p_level_id, d.document_type_id, d.needs_translation
    from desired d
    where not exists (
      select 1 from public.requirements r
      where r.country_id = p_country_id
        and r.level_id = p_level_id
        and r.document_type_id = d.document_type_id
    )
    returning id
  )
  select
    (select count(*) from inserted_rows),
    (select count(*) from updated_rows),
    (select count(*) from deleted)
  into v_added, v_updated, v_removed;

  return jsonb_build_object(
    'added', v_added,
    'updated', v_updated,
    'removed', v_removed,
    'affected_open_students', v_open_students
  );
end;
$$;

revoke all on function public.save_country_level_requirements(uuid, uuid, jsonb) from public;
grant execute on function public.save_country_level_requirements(uuid, uuid, jsonb) to authenticated;

-- 5. Transactional copy_requirements RPC (single DB transaction + activity_log)
create or replace function public.copy_requirements(
  p_source_country_id uuid,
  p_source_level_id uuid,
  p_mode text,
  p_targets jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target record;
  v_pair record;
  v_added_total integer := 0;
  v_updated_total integer := 0;
  v_removed_total integer := 0;
  v_added integer := 0;
  v_updated integer := 0;
  v_removed integer := 0;
  v_open_count integer := 0;
  v_affected_students_total integer := 0;
  v_pair_count integer := 0;
  v_target_summaries jsonb := '[]'::jsonb;
  v_country_code text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  if p_mode not in ('add', 'replace') then
    raise exception 'Invalid copy mode: %', p_mode;
  end if;

  select code into v_country_code from public.countries where id = p_source_country_id;
  if not found then
    raise exception 'Invalid source country_id';
  end if;

  if p_source_level_id is not null and not exists (
    select 1 from public.levels where id = p_source_level_id
  ) then
    raise exception 'Invalid source level_id';
  end if;

  if p_targets is null or jsonb_typeof(p_targets) <> 'array' or jsonb_array_length(p_targets) = 0 then
    raise exception 'At least one target is required';
  end if;

  perform set_config('app.bulk_requirement_copy', 'on', true);

  for v_pair in
    select distinct
      (t ->> 'country_id')::uuid as target_country_id,
      case
        when p_source_level_id is null then l.id
        else nullif(t ->> 'level_id', '')::uuid
      end as target_level_id,
      coalesce(p_source_level_id, l.id) as source_level_id
    from jsonb_array_elements(p_targets) as t
    join public.levels l
      on (p_source_level_id is null or l.id = nullif(t ->> 'level_id', '')::uuid)
  loop
    if not exists (select 1 from public.countries where id = v_pair.target_country_id) then
      raise exception 'Invalid target country_id';
    end if;
    if v_pair.target_level_id is null or not exists (
      select 1 from public.levels where id = v_pair.target_level_id
    ) then
      raise exception 'Invalid target level_id';
    end if;

    if v_pair.target_country_id = p_source_country_id
       and v_pair.target_level_id = v_pair.source_level_id then
      continue;
    end if;

    v_pair_count := v_pair_count + 1;
    v_added := 0;
    v_updated := 0;
    v_removed := 0;

    if p_mode = 'replace' then
      with deleted_rows as (
        delete from public.requirements r
        where r.country_id = v_pair.target_country_id
          and r.level_id = v_pair.target_level_id
          and not exists (
            select 1 from public.requirements src
            where src.country_id = p_source_country_id
              and src.level_id = v_pair.source_level_id
              and src.document_type_id = r.document_type_id
          )
        returning r.id
      )
      select count(*) into v_removed from deleted_rows;

      with updated_rows as (
        update public.requirements r
        set needs_translation = src.needs_translation,
            updated_at = now()
        from public.requirements src
        where r.country_id = v_pair.target_country_id
          and r.level_id = v_pair.target_level_id
          and src.country_id = p_source_country_id
          and src.level_id = v_pair.source_level_id
          and r.document_type_id = src.document_type_id
          and r.needs_translation is distinct from src.needs_translation
        returning r.id
      )
      select count(*) into v_updated from updated_rows;
    end if;

    with inserted_rows as (
      insert into public.requirements (country_id, level_id, document_type_id, needs_translation)
      select
        v_pair.target_country_id,
        v_pair.target_level_id,
        src.document_type_id,
        src.needs_translation
      from public.requirements src
      where src.country_id = p_source_country_id
        and src.level_id = v_pair.source_level_id
      on conflict (country_id, level_id, document_type_id) do nothing
      returning id
    )
    select count(*) into v_added from inserted_rows;

    select count(*) into v_open_count
    from public.students s
    where s.country_id = v_pair.target_country_id
      and s.level_id = v_pair.target_level_id
      and s.status = 'open';

    v_added_total := v_added_total + v_added;
    v_updated_total := v_updated_total + v_updated;
    v_removed_total := v_removed_total + v_removed;
    v_affected_students_total := v_affected_students_total + v_open_count;

    v_target_summaries := v_target_summaries || jsonb_build_array(
      jsonb_build_object(
        'country_id', v_pair.target_country_id,
        'level_id', v_pair.target_level_id,
        'added', v_added,
        'updated', v_updated,
        'removed', v_removed,
        'open_students', v_open_count
      )
    );
  end loop;

  if v_pair_count = 0 then
    raise exception 'No valid target distinct from source';
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    'requirements_copied',
    'requirements',
    p_source_country_id,
    null,
    '{}'::jsonb,
    jsonb_build_object(
      'mode', p_mode,
      'source_country_id', p_source_country_id,
      'source_country_code', v_country_code,
      'source_level_id', p_source_level_id,
      'targets_count', v_pair_count,
      'added_count', v_added_total,
      'updated_count', v_updated_total,
      'removed_count', v_removed_total,
      'affected_open_students', v_affected_students_total,
      'targets', v_target_summaries
    )
  );

  return jsonb_build_object(
    'targets_count', v_pair_count,
    'added', v_added_total,
    'updated', v_updated_total,
    'removed', v_removed_total,
    'affected_open_students', v_affected_students_total
  );
end;
$$;

revoke all on function public.copy_requirements(uuid, uuid, text, jsonb) from public;
grant execute on function public.copy_requirements(uuid, uuid, text, jsonb) to authenticated;
