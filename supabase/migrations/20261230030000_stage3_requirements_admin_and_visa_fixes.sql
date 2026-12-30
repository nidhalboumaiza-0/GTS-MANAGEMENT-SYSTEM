-- Stage 3: Unified required-documents admin controls, verification/human-edit guards,
-- visa level filtering (Bug 3.1), missing visa document types/lines (Bug 3.2),
-- unassigned visa file type picker RPC (Bug 3.4), and safe document-type deletion.

-- 1. Extend visa_requirements and scholarship_requirements for admin editing
alter table public.visa_requirements
  add column if not exists applies_to_levels text[],
  add column if not exists sort_order integer not null default 0;

alter table public.scholarship_requirements
  add column if not exists sort_order integer not null default 0;

-- Backfill applies_to_levels from existing applies_to values (NULL = all levels).
update public.visa_requirements
set applies_to_levels = case lower(coalesce(applies_to, 'all'))
  when 'all' then null
  when 'licence' then array['licence']::text[]
  when 'master' then array['master']::text[]
  when 'doctorate' then array['doctorat']::text[]
  when 'doctorat' then array['doctorat']::text[]
  when 'ingenieur' then array['ingenieur']::text[]
  else null
end
where applies_to_levels is null
  and lower(coalesce(applies_to, 'all')) <> 'all';

-- 2. Level-matching helper (normalises doctorat/doctorate; ingenieur gets optional on unmatched level-specific rows)
create or replace function public.visa_requirement_level_mode(
  p_applies_to text,
  p_applies_to_levels text[],
  p_level_code text
)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_norm_level text := lower(btrim(coalesce(p_level_code, '')));
  v_norm_single text := lower(btrim(coalesce(p_applies_to, 'all')));
begin
  if v_norm_level = 'doctorate' then v_norm_level := 'doctorat'; end if;
  if v_norm_single = 'doctorate' then v_norm_single := 'doctorat'; end if;

  if p_applies_to_levels is not null and array_length(p_applies_to_levels, 1) > 0 then
    if v_norm_level = any(p_applies_to_levels) then
      return 'required';
    end if;
    if v_norm_level = 'ingenieur' then
      return 'optional';
    end if;
    return 'skip';
  end if;

  if v_norm_single = '' or v_norm_single = 'all' then
    return 'required';
  end if;

  if v_norm_level = v_norm_single then
    return 'required';
  end if;

  if v_norm_level = 'ingenieur' then
    return 'optional';
  end if;

  return 'skip';
end;
$$;

revoke all on function public.visa_requirement_level_mode(text, text[], text) from public, anon;
grant execute on function public.visa_requirement_level_mode(text, text[], text) to authenticated, service_role;

-- 3. Bug 3.1: Level-aware create_visa_student_file()
create or replace function public.create_visa_student_file(
  p_student_id uuid,
  p_visa_type_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_visa record;
  v_level_code text;
  v_docs_source_id uuid;
  v_file_id uuid;
begin
  if v_uid is null or not public.can_edit_student(p_student_id) then
    raise exception 'Forbidden';
  end if;

  select vt.id, vt.country_id, vt.visa_type, vt.docs_source_visa_type_id
  into v_visa
  from public.visa_types vt
  where vt.id = p_visa_type_id and vt.is_active = true;

  if not found then
    raise exception 'Visa type not found';
  end if;

  if exists (
    select 1 from public.student_files sf
    where sf.student_id = p_student_id
      and sf.kind = 'visa'
      and sf.visa_type_id = p_visa_type_id
  ) then
    raise exception 'Visa file already exists for this student';
  end if;

  select l.code into v_level_code
  from public.students s
  join public.levels l on l.id = s.level_id
  where s.id = p_student_id;

  insert into public.student_files (
    student_id, kind, country_id, visa_type_id, visa_type, status, created_by
  )
  values (
    p_student_id, 'visa', v_visa.country_id, v_visa.id, v_visa.visa_type, 'open', v_uid
  )
  returning id into v_file_id;

  v_docs_source_id := coalesce(v_visa.docs_source_visa_type_id, v_visa.id);

  insert into public.student_documents (
    student_id, student_file_id, document_type_id, year_label,
    is_required, needs_translation, status, note, origin
  )
  select
    p_student_id,
    v_file_id,
    vr.document_type_id,
    null,
    (public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, v_level_code) = 'required'),
    vr.needs_translation,
    'missing',
    vr.notes,
    'visa'
  from public.visa_requirements vr
  join public.document_types dt on dt.id = vr.document_type_id
  where vr.visa_type_id = v_docs_source_id
    and dt.is_active = true
    and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, v_level_code) <> 'skip'
  on conflict (student_file_id, document_type_id, year_label) do nothing;

  perform public.recompute_student_file_status(v_file_id);
  return v_file_id;
end;
$$;

revoke all on function public.create_visa_student_file(uuid, uuid) from public, anon;
grant execute on function public.create_visa_student_file(uuid, uuid) to authenticated, service_role;

-- 4. Bug 3.1 cleanup: apply level-filtering ONLY on existing open visa files BEFORE adding new Bug 3.2 lines
do $$
declare
  rec record;
begin
  for rec in
    select sf.id as file_id, coalesce(vt.docs_source_visa_type_id, sf.visa_type_id) as src_id, l.code as level_code
    from public.student_files sf
    join public.students s on s.id = sf.student_id
    join public.levels l on l.id = s.level_id
    left join public.visa_types vt on vt.id = sf.visa_type_id
    where sf.kind = 'visa'
      and sf.status = 'open'
      and s.status = 'open'
      and sf.visa_type_id is not null
  loop
    -- Remove missing, 0-file, non-manual visa rows that do NOT apply to the student's level
    delete from public.student_documents sd
    where sd.student_file_id = rec.file_id
      and sd.origin = 'visa'
      and sd.manual_override = false
      and sd.excluded_at is null
      and sd.status = 'missing'
      and not exists (select 1 from public.document_files df where df.student_document_id = sd.id)
      and exists (
        select 1 from public.visa_requirements vr
        where vr.visa_type_id = rec.src_id
          and vr.document_type_id = sd.document_type_id
      )
      and not exists (
        select 1 from public.visa_requirements vr
        where vr.visa_type_id = rec.src_id
          and vr.document_type_id = sd.document_type_id
          and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) <> 'skip'
      );

    -- Mark rows that DO have files or non-missing status (or ingenieur unmatched) optional
    update public.student_documents sd
    set is_required = false, updated_at = now()
    where sd.student_file_id = rec.file_id
      and sd.origin = 'visa'
      and sd.manual_override = false
      and sd.excluded_at is null
      and sd.is_required = true
      and exists (
        select 1 from public.visa_requirements vr
        where vr.visa_type_id = rec.src_id
          and vr.document_type_id = sd.document_type_id
      )
      and not exists (
        select 1 from public.visa_requirements vr
        where vr.visa_type_id = rec.src_id
          and vr.document_type_id = sd.document_type_id
          and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) = 'required'
      );

    perform public.recompute_student_file_status(rec.file_id);
  end loop;
end $$;

-- 5. Bug 3.2: Add 10 missing document types and unmerge/add missing visa_requirements lines (unverified)
-- Note: NOT applied to open student files here; admin applies via "Appliquer aux dossiers visa ouverts".
insert into public.document_types (code, name_fr, name_en, name_ar, is_active, sort_order, one_per_year, is_sensitive)
values
  ('study_plan', 'Plan d''études', 'Study plan', 'خطة الدراسة', true, 120, false, false),
  ('departure_declaration', 'Engagement de départ après études', 'Declaration to leave after studies', 'التزام بالمغادرة بعد الدراسة', true, 121, false, false),
  ('doctoral_supervisor_confirmation', 'Confirmation du directeur de thèse', 'Doctoral supervisor confirmation', 'تأكيد المشرف على الدكتوراه', true, 122, false, false),
  ('research_authorisation', 'Autorisation de recherche (UGE-CE)', 'Research residence authorisation (UGE-CE)', 'تصريح إقامة للبحث العلمي (UGE-CE)', true, 123, false, false),
  ('nie_certificate', 'NIE et certificat électronique', 'NIE and electronic certificate', 'رقم الأجنبي (NIE) والشهادة الإلكترونية', true, 124, false, false),
  ('sworn_declaration', 'Déclaration sur l''honneur', 'Statement on one''s own responsibility', 'تصريح على الشرف', true, 125, false, false),
  ('consular_residence_proof', 'Justificatif de résidence dans la circonscription consulaire', 'Proof of residence in consular area', 'إثبات الإقامة في الدائرة القنصلية', true, 126, false, false),
  ('hosting_agreement', 'Convention d''accueil', 'Hosting agreement', 'اتفاقية استضافة', true, 127, false, false),
  ('invitation_letter', 'Lettre d''invitation', 'Letter of invitation', 'خطاب دعوة', true, 128, false, false),
  ('aima_criminal_record_request', 'Demande d''extrait judiciaire SEF/AIMA', 'SEF/AIMA criminal record enquiry request', 'طلب التحقق من السجل العدلي SEF/AIMA', true, 129, false, false)
on conflict (code) do nothing;

-- Unmerge previously combined source_labels cleanly
update public.visa_requirements vr
set source_label = 'Letter of admission'
from public.visa_types vt
join public.countries c on c.id = vt.country_id
where vr.visa_type_id = vt.id
  and c.code = 'ch'
  and vt.visa_type = 'long_stay_student'
  and vr.source_label = 'Letter of admission / Doctoral admission / supervisor confirmation';

update public.visa_requirements vr
set source_label = 'Proof of enrolment or pre-enrolment'
from public.visa_types vt
join public.countries c on c.id = vt.country_id
where vr.visa_type_id = vt.id
  and c.code = 'it'
  and vt.visa_type = 'long_stay_student'
  and vr.source_label = 'Proof of enrolment or pre-enrolment / Letter of invitation';

update public.visa_requirements vr
set source_label = 'Criminal record certificate'
from public.visa_types vt
join public.countries c on c.id = vt.country_id
where vr.visa_type_id = vt.id
  and c.code = 'pt'
  and vt.visa_type = 'long_stay_student'
  and vr.source_label = 'Criminal record certificate / SEF/AIMA criminal record enquiry request';

-- Insert the 10 missing visa requirement lines from the agency's own source JSON
insert into public.visa_requirements (
  visa_type_id, country_id, visa_type, document_type_id,
  needs_translation, applies_to, applies_to_levels, source_label, source, sort_order
)
select
  vt.id,
  c.id,
  vt.visa_type,
  dt.id,
  false,
  v.applies_to,
  case when v.applies_to = 'doctorate' then array['doctorat']::text[] else null end,
  v.source_label,
  'tunisian_student_visa_scholarships.json (Stage 3 audit)',
  v.sort_order
from (values
  ('ch', 'long_stay_student', 'study_plan', 'all', 'Study plan', 20),
  ('ch', 'long_stay_student', 'departure_declaration', 'all', 'Declaration to leave Switzerland after studies', 21),
  ('ch', 'long_stay_student', 'doctoral_supervisor_confirmation', 'doctorate', 'Doctoral admission / supervisor confirmation', 22),
  ('es', 'doctorate', 'research_authorisation', 'doctorate', 'National research residence authorisation (UGE-CE)', 20),
  ('es', 'doctorate', 'nie_certificate', 'doctorate', 'Foreigner Identity Number (NIE) and electronic certificate', 21),
  ('es', 'doctorate', 'sworn_declaration', 'doctorate', 'Statement on one''s own responsibility', 22),
  ('es', 'long_stay_student', 'consular_residence_proof', 'all', 'Proof of residence in the consular demarcation', 20),
  ('fr', 'doctorate', 'hosting_agreement', 'doctorate', 'Hosting agreement (convention d''accueil)', 20),
  ('it', 'long_stay_student', 'invitation_letter', 'all', 'Letter of invitation', 20),
  ('pt', 'long_stay_student', 'aima_criminal_record_request', 'all', 'SEF/AIMA criminal record enquiry request', 20)
) as v(country_code, visa_type, doc_code, applies_to, source_label, sort_order)
join public.countries c on c.code = v.country_code
join public.visa_types vt on vt.country_id = c.id and vt.visa_type = v.visa_type
join public.document_types dt on dt.code = v.doc_code
where not exists (
  select 1 from public.visa_requirements vr
  where vr.visa_type_id = vt.id and vr.document_type_id = dt.id
);

-- Seed unverified tracker rows for all visa types and scholarships
insert into public.requirement_list_verifications (list_kind, visa_type_id, verified_at, verified_by, edited_by_human)
select 'visa', vt.id, null, null, false from public.visa_types vt
on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id) do nothing;

insert into public.requirement_list_verifications (list_kind, scholarship_id, verified_at, verified_by, edited_by_human)
select 'scholarship', s.id, null, null, false from public.scholarships s
on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id) do nothing;

-- 6. Admin RPC: Save base_requirements + mark edited_by_human
create or replace function public.save_base_requirements(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_added integer := 0;
  v_updated integer := 0;
  v_removed integer := 0;
  v_open_students integer := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'Forbidden';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'p_items must be a JSON array';
  end if;

  select count(*) into v_open_students
  from public.students s
  join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
  where s.status = 'open' and sf.status = 'open';

  with desired as (
    select
      (item ->> 'document_type_id')::uuid as document_type_id,
      nullif(btrim(coalesce(item ->> 'level_id', '')), '')::uuid as level_id,
      coalesce((item ->> 'needs_translation')::boolean, false) as needs_translation,
      nullif(btrim(coalesce(item ->> 'note', '')), '') as note,
      coalesce((item ->> 'sort_order')::integer, 0) as sort_order
    from jsonb_array_elements(p_items) as item
  ),
  del as (
    delete from public.base_requirements br
    where not exists (
      select 1 from desired d
      where d.document_type_id = br.document_type_id
        and d.level_id is not distinct from br.level_id
    )
    returning br.id
  ),
  upd as (
    update public.base_requirements br
    set needs_translation = d.needs_translation,
        note = d.note,
        sort_order = d.sort_order,
        updated_at = now()
    from desired d
    where br.document_type_id = d.document_type_id
      and br.level_id is not distinct from d.level_id
      and (
        br.needs_translation is distinct from d.needs_translation
        or br.note is distinct from d.note
        or br.sort_order is distinct from d.sort_order
      )
    returning br.id
  ),
  ins as (
    insert into public.base_requirements (document_type_id, level_id, needs_translation, note, sort_order)
    select d.document_type_id, d.level_id, d.needs_translation, d.note, d.sort_order
    from desired d
    where not exists (
      select 1 from public.base_requirements br
      where br.document_type_id = d.document_type_id
        and br.level_id is not distinct from d.level_id
    )
    returning id
  )
  select (select count(*) from ins), (select count(*) from upd), (select count(*) from del)
  into v_added, v_updated, v_removed;

  insert into public.requirement_list_verifications (list_kind, edited_by_human)
  values ('base', true)
  on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id)
  do update set edited_by_human = true, updated_at = now();

  return jsonb_build_object(
    'added', v_added, 'updated', v_updated, 'removed', v_removed, 'affected_open_students', v_open_students
  );
end;
$$;

revoke all on function public.save_base_requirements(jsonb) from public, anon;
grant execute on function public.save_base_requirements(jsonb) to authenticated, service_role;

-- 7. Update save_country_level_requirements to persist note, sort_order, and edited_by_human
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
  if not (select public.is_admin()) then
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
  join public.student_files sf on sf.student_id = s.id and sf.kind = 'application'
  where s.country_id = p_country_id
    and s.level_id = p_level_id
    and s.status = 'open'
    and sf.status = 'open';

  with desired as (
    select
      (item ->> 'document_type_id')::uuid as document_type_id,
      coalesce((item ->> 'needs_translation')::boolean, false) as needs_translation,
      nullif(btrim(coalesce(item ->> 'note', '')), '') as note,
      coalesce((item ->> 'sort_order')::integer, 0) as sort_order
    from jsonb_array_elements(p_items) as item
  ),
  deleted as (
    delete from public.requirements r
    where r.country_id = p_country_id
      and r.level_id = p_level_id
      and not exists (select 1 from desired d where d.document_type_id = r.document_type_id)
    returning r.id
  ),
  updated_rows as (
    update public.requirements r
    set needs_translation = d.needs_translation,
        note = d.note,
        sort_order = d.sort_order,
        updated_at = now()
    from desired d
    where r.country_id = p_country_id
      and r.level_id = p_level_id
      and r.document_type_id = d.document_type_id
      and (
        r.needs_translation is distinct from d.needs_translation
        or r.note is distinct from d.note
        or r.sort_order is distinct from d.sort_order
      )
    returning r.id
  ),
  inserted as (
    insert into public.requirements (country_id, level_id, document_type_id, needs_translation, note, sort_order)
    select p_country_id, p_level_id, d.document_type_id, d.needs_translation, d.note, d.sort_order
    from desired d
    where not exists (
      select 1 from public.requirements r
      where r.country_id = p_country_id and r.level_id = p_level_id and r.document_type_id = d.document_type_id
    )
    returning id
  )
  select (select count(*) from inserted), (select count(*) from updated_rows), (select count(*) from deleted)
  into v_added, v_updated, v_removed;

  insert into public.requirement_list_verifications (list_kind, country_id, level_id, edited_by_human)
  values ('country_level', p_country_id, p_level_id, true)
  on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id)
  do update set edited_by_human = true, updated_at = now();

  return jsonb_build_object(
    'added', v_added, 'updated', v_updated, 'removed', v_removed, 'affected_open_students', v_open_students
  );
end;
$$;

revoke all on function public.save_country_level_requirements(uuid, uuid, jsonb) from public, anon;
grant execute on function public.save_country_level_requirements(uuid, uuid, jsonb) to authenticated, service_role;

-- 8. Admin RPCs for Visa & Scholarship lists, verification, shared-list splitting, open-file sync, and Bug 3.4 picker
create or replace function public.save_visa_requirements_list(p_visa_type_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visa record;
  v_uid uuid := (select auth.uid());
begin
  if not (select public.is_admin()) then raise exception 'Forbidden'; end if;
  select id, country_id, visa_type, docs_source_visa_type_id into v_visa from public.visa_types where id = p_visa_type_id;
  if not found then raise exception 'Visa type not found'; end if;
  if v_visa.docs_source_visa_type_id is not null then
    raise exception 'Shared visa list must be separated first';
  end if;

  delete from public.visa_requirements where visa_type_id = p_visa_type_id;
  insert into public.visa_requirements (
    visa_type_id, country_id, visa_type, document_type_id, needs_translation,
    legalisation_or_apostille, applies_to, applies_to_levels, source_label, notes, source, sort_order
  )
  select
    p_visa_type_id,
    v_visa.country_id,
    v_visa.visa_type,
    (item ->> 'document_type_id')::uuid,
    coalesce((item ->> 'needs_translation')::boolean, false),
    nullif(btrim(coalesce(item ->> 'legalisation_or_apostille', '')), ''),
    coalesce(nullif(btrim(coalesce(item ->> 'applies_to', '')), ''), 'all'),
    case
      when jsonb_typeof(item -> 'applies_to_levels') = 'array' and jsonb_array_length(item -> 'applies_to_levels') > 0
        then array(select jsonb_array_elements_text(item -> 'applies_to_levels'))
      else null
    end,
    nullif(btrim(coalesce(item ->> 'source_label', '')), ''),
    nullif(btrim(coalesce(item ->> 'notes', '')), ''),
    'admin',
    coalesce((item ->> 'sort_order')::integer, 0)
  from jsonb_array_elements(p_items) as item;

  insert into public.requirement_list_verifications (list_kind, visa_type_id, edited_by_human)
  values ('visa', p_visa_type_id, true)
  on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id)
  do update set edited_by_human = true, updated_at = now();

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (v_uid, 'requirement_update', 'visa_requirements', p_visa_type_id, jsonb_build_object('visa_type', v_visa.visa_type, 'items_count', jsonb_array_length(p_items)));

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.save_visa_requirements_list(uuid, jsonb) from public, anon;
grant execute on function public.save_visa_requirements_list(uuid, jsonb) to authenticated, service_role;

create or replace function public.split_visa_shared_document_list(p_visa_type_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visa record;
  v_uid uuid := (select auth.uid());
  v_copied integer := 0;
begin
  if not (select public.is_admin()) then raise exception 'Forbidden'; end if;
  select id, country_id, visa_type, docs_source_visa_type_id into v_visa from public.visa_types where id = p_visa_type_id;
  if not found or v_visa.docs_source_visa_type_id is null then
    raise exception 'Visa type does not share a list';
  end if;

  insert into public.visa_requirements (
    visa_type_id, country_id, visa_type, document_type_id, needs_translation,
    legalisation_or_apostille, applies_to, applies_to_levels, source_label, notes, source, sort_order
  )
  select
    v_visa.id, v_visa.country_id, v_visa.visa_type, vr.document_type_id, vr.needs_translation,
    vr.legalisation_or_apostille, vr.applies_to, vr.applies_to_levels, vr.source_label, vr.notes, 'admin_split', vr.sort_order
  from public.visa_requirements vr
  where vr.visa_type_id = v_visa.docs_source_visa_type_id;
  get diagnostics v_copied = row_count;

  update public.visa_types set docs_source_visa_type_id = null, updated_at = now() where id = v_visa.id;

  insert into public.requirement_list_verifications (list_kind, visa_type_id, edited_by_human)
  values ('visa', v_visa.id, true)
  on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id)
  do update set edited_by_human = true, updated_at = now();

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (v_uid, 'requirement_update', 'visa_types', v_visa.id, jsonb_build_object('action', 'split_shared_list', 'copied', v_copied));

  return jsonb_build_object('copied', v_copied);
end;
$$;

revoke all on function public.split_visa_shared_document_list(uuid) from public, anon;
grant execute on function public.split_visa_shared_document_list(uuid) to authenticated, service_role;

create or replace function public.apply_visa_requirements_to_open_files(p_visa_type_id uuid, p_dry_run boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target_ids uuid[];
  v_files integer := 0;
  v_added integer := 0;
  v_removed integer := 0;
  v_kept_opt integer := 0;
  rec record;
  v_cnt integer;
begin
  if not (select public.is_admin()) then raise exception 'Forbidden'; end if;

  select array_agg(vt.id) into v_target_ids
  from public.visa_types vt
  where vt.id = p_visa_type_id or vt.docs_source_visa_type_id = p_visa_type_id;

  for rec in
    select sf.id as file_id, sf.student_id, coalesce(vt.docs_source_visa_type_id, sf.visa_type_id) as src_id, l.code as level_code
    from public.student_files sf
    join public.students s on s.id = sf.student_id
    join public.levels l on l.id = s.level_id
    join public.visa_types vt on vt.id = sf.visa_type_id
    where sf.kind = 'visa'
      and sf.status = 'open'
      and s.status = 'open'
      and sf.visa_type_id = any(v_target_ids)
  loop
    v_files := v_files + 1;

    select count(*) into v_cnt
    from public.visa_requirements vr
    join public.document_types dt on dt.id = vr.document_type_id and dt.is_active = true
    where vr.visa_type_id = rec.src_id
      and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) <> 'skip'
      and not exists (select 1 from public.student_documents sd where sd.student_file_id = rec.file_id and sd.document_type_id = vr.document_type_id and sd.year_label is null);
    v_added := v_added + v_cnt;

    select count(*) into v_cnt
    from public.student_documents sd
    where sd.student_file_id = rec.file_id
      and sd.origin = 'visa' and sd.manual_override = false and sd.excluded_at is null and sd.status = 'missing'
      and not exists (select 1 from public.document_files df where df.student_document_id = sd.id)
      and not exists (
        select 1 from public.visa_requirements vr
        where vr.visa_type_id = rec.src_id and vr.document_type_id = sd.document_type_id
          and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) <> 'skip'
      );
    v_removed := v_removed + v_cnt;

    select count(*) into v_cnt
    from public.student_documents sd
    where sd.student_file_id = rec.file_id
      and sd.origin = 'visa' and sd.manual_override = false and sd.excluded_at is null and sd.is_required = true
      and (sd.status <> 'missing' or exists (select 1 from public.document_files df where df.student_document_id = sd.id))
      and not exists (
        select 1 from public.visa_requirements vr
        where vr.visa_type_id = rec.src_id and vr.document_type_id = sd.document_type_id
          and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) = 'required'
      );
    v_kept_opt := v_kept_opt + v_cnt;

    if not coalesce(p_dry_run, false) then
      insert into public.student_documents (student_id, student_file_id, document_type_id, year_label, is_required, needs_translation, status, note, origin)
      select rec.student_id, rec.file_id, vr.document_type_id, null,
        (public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) = 'required'),
        vr.needs_translation, 'missing', vr.notes, 'visa'
      from public.visa_requirements vr
      join public.document_types dt on dt.id = vr.document_type_id and dt.is_active = true
      where vr.visa_type_id = rec.src_id
        and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) <> 'skip'
      on conflict (student_file_id, document_type_id, year_label) do nothing;

      delete from public.student_documents sd
      where sd.student_file_id = rec.file_id
        and sd.origin = 'visa' and sd.manual_override = false and sd.excluded_at is null and sd.status = 'missing'
        and not exists (select 1 from public.document_files df where df.student_document_id = sd.id)
        and not exists (
          select 1 from public.visa_requirements vr
          where vr.visa_type_id = rec.src_id and vr.document_type_id = sd.document_type_id
            and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) <> 'skip'
        );

      update public.student_documents sd
      set is_required = false, updated_at = now()
      where sd.student_file_id = rec.file_id
        and sd.origin = 'visa' and sd.manual_override = false and sd.excluded_at is null and sd.is_required = true
        and not exists (
          select 1 from public.visa_requirements vr
          where vr.visa_type_id = rec.src_id and vr.document_type_id = sd.document_type_id
            and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, rec.level_code) = 'required'
        );

      perform public.recompute_student_file_status(rec.file_id);
    end if;
  end loop;

  if not coalesce(p_dry_run, false) then
    insert into public.activity_log (actor_id, action, entity, entity_id, details)
    values (v_uid, 'requirement_update', 'visa_requirements', p_visa_type_id, jsonb_build_object('action', 'apply_open_files', 'files', v_files, 'added', v_added, 'removed', v_removed, 'kept_optional', v_kept_opt));
  end if;

  return jsonb_build_object('affected_open_files', v_files, 'added', v_added, 'removed', v_removed, 'kept_optional', v_kept_opt);
end;
$$;

revoke all on function public.apply_visa_requirements_to_open_files(uuid, boolean) from public, anon;
grant execute on function public.apply_visa_requirements_to_open_files(uuid, boolean) to authenticated, service_role;

create or replace function public.save_scholarship_requirements_list(p_scholarship_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not (select public.is_admin()) then raise exception 'Forbidden'; end if;
  if not exists (select 1 from public.scholarships where id = p_scholarship_id) then raise exception 'Scholarship not found'; end if;

  delete from public.scholarship_requirements where scholarship_id = p_scholarship_id;
  insert into public.scholarship_requirements (scholarship_id, document_type_id, needs_translation, legalisation_or_apostille, notes, sort_order)
  select
    p_scholarship_id,
    (item ->> 'document_type_id')::uuid,
    coalesce((item ->> 'needs_translation')::boolean, false),
    nullif(btrim(coalesce(item ->> 'legalisation_or_apostille', '')), ''),
    nullif(btrim(coalesce(item ->> 'notes', '')), ''),
    coalesce((item ->> 'sort_order')::integer, 0)
  from jsonb_array_elements(p_items) as item;

  insert into public.requirement_list_verifications (list_kind, scholarship_id, edited_by_human)
  values ('scholarship', p_scholarship_id, true)
  on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id)
  do update set edited_by_human = true, updated_at = now();

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (v_uid, 'requirement_update', 'scholarship_requirements', p_scholarship_id, jsonb_build_object('items_count', jsonb_array_length(p_items)));

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.save_scholarship_requirements_list(uuid, jsonb) from public, anon;
grant execute on function public.save_scholarship_requirements_list(uuid, jsonb) to authenticated, service_role;

create or replace function public.apply_scholarship_requirements_to_open_files(p_scholarship_id uuid, p_dry_run boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_files integer := 0;
  v_added integer := 0;
  v_removed integer := 0;
  v_kept_opt integer := 0;
  rec record;
  v_cnt integer;
begin
  if not (select public.is_admin()) then raise exception 'Forbidden'; end if;

  for rec in
    select sf.id as file_id, sf.student_id
    from public.student_files sf
    join public.students s on s.id = sf.student_id
    where sf.kind = 'scholarship' and sf.status = 'open' and s.status = 'open' and sf.scholarship_id = p_scholarship_id
  loop
    v_files := v_files + 1;

    select count(*) into v_cnt
    from public.scholarship_requirements sr
    join public.document_types dt on dt.id = sr.document_type_id and dt.is_active = true
    where sr.scholarship_id = p_scholarship_id
      and not exists (select 1 from public.student_documents sd where sd.student_file_id = rec.file_id and sd.document_type_id = sr.document_type_id and sd.year_label is null);
    v_added := v_added + v_cnt;

    select count(*) into v_cnt
    from public.student_documents sd
    where sd.student_file_id = rec.file_id
      and sd.origin = 'scholarship' and sd.manual_override = false and sd.excluded_at is null and sd.status = 'missing'
      and not exists (select 1 from public.document_files df where df.student_document_id = sd.id)
      and not exists (select 1 from public.scholarship_requirements sr where sr.scholarship_id = p_scholarship_id and sr.document_type_id = sd.document_type_id);
    v_removed := v_removed + v_cnt;

    select count(*) into v_cnt
    from public.student_documents sd
    where sd.student_file_id = rec.file_id
      and sd.origin = 'scholarship' and sd.manual_override = false and sd.excluded_at is null and sd.is_required = true
      and (sd.status <> 'missing' or exists (select 1 from public.document_files df where df.student_document_id = sd.id))
      and not exists (select 1 from public.scholarship_requirements sr where sr.scholarship_id = p_scholarship_id and sr.document_type_id = sd.document_type_id);
    v_kept_opt := v_kept_opt + v_cnt;

    if not coalesce(p_dry_run, false) then
      insert into public.student_documents (student_id, student_file_id, document_type_id, year_label, is_required, needs_translation, status, note, origin)
      select rec.student_id, rec.file_id, sr.document_type_id, null, true, sr.needs_translation, 'missing', sr.notes, 'scholarship'
      from public.scholarship_requirements sr
      join public.document_types dt on dt.id = sr.document_type_id and dt.is_active = true
      where sr.scholarship_id = p_scholarship_id
      on conflict (student_file_id, document_type_id, year_label) do nothing;

      delete from public.student_documents sd
      where sd.student_file_id = rec.file_id
        and sd.origin = 'scholarship' and sd.manual_override = false and sd.excluded_at is null and sd.status = 'missing'
        and not exists (select 1 from public.document_files df where df.student_document_id = sd.id)
        and not exists (select 1 from public.scholarship_requirements sr where sr.scholarship_id = p_scholarship_id and sr.document_type_id = sd.document_type_id);

      update public.student_documents sd
      set is_required = false, updated_at = now()
      where sd.student_file_id = rec.file_id
        and sd.origin = 'scholarship' and sd.manual_override = false and sd.excluded_at is null and sd.is_required = true
        and not exists (select 1 from public.scholarship_requirements sr where sr.scholarship_id = p_scholarship_id and sr.document_type_id = sd.document_type_id);

      perform public.recompute_student_file_status(rec.file_id);
    end if;
  end loop;

  if not coalesce(p_dry_run, false) then
    insert into public.activity_log (actor_id, action, entity, entity_id, details)
    values (v_uid, 'requirement_update', 'scholarship_requirements', p_scholarship_id, jsonb_build_object('action', 'apply_open_files', 'files', v_files, 'added', v_added, 'removed', v_removed, 'kept_optional', v_kept_opt));
  end if;

  return jsonb_build_object('affected_open_files', v_files, 'added', v_added, 'removed', v_removed, 'kept_optional', v_kept_opt);
end;
$$;

revoke all on function public.apply_scholarship_requirements_to_open_files(uuid, boolean) from public, anon;
grant execute on function public.apply_scholarship_requirements_to_open_files(uuid, boolean) to authenticated, service_role;

create or replace function public.mark_requirement_list_verified(
  p_list_kind text,
  p_country_id uuid default null,
  p_level_id uuid default null,
  p_visa_type_id uuid default null,
  p_scholarship_id uuid default null,
  p_verified boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not (select public.is_admin()) then raise exception 'Forbidden'; end if;

  insert into public.requirement_list_verifications (
    list_kind, country_id, level_id, visa_type_id, scholarship_id, verified_at, verified_by, edited_by_human
  )
  values (
    p_list_kind, p_country_id, p_level_id, p_visa_type_id, p_scholarship_id,
    case when p_verified then now() else null end,
    case when p_verified then v_uid else null end,
    true
  )
  on conflict (list_kind, country_id, level_id, visa_type_id, scholarship_id)
  do update set
    verified_at = case when p_verified then now() else null end,
    verified_by = case when p_verified then v_uid else null end,
    edited_by_human = true,
    updated_at = now();

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (
    v_uid,
    'requirement_update',
    'requirement_list_verifications',
    coalesce(p_visa_type_id, p_scholarship_id, p_country_id),
    jsonb_build_object('list_kind', p_list_kind, 'verified', p_verified)
  );
end;
$$;

revoke all on function public.mark_requirement_list_verified(text, uuid, uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.mark_requirement_list_verified(text, uuid, uuid, uuid, uuid, boolean) to authenticated, service_role;

create or replace function public.assign_visa_type_to_student_file(
  p_student_file_id uuid,
  p_visa_type_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_file record;
  v_visa record;
  v_level_code text;
  v_src_id uuid;
begin
  select sf.id, sf.student_id, sf.kind into v_file from public.student_files sf where sf.id = p_student_file_id;
  if not found or v_file.kind <> 'visa' then raise exception 'Visa file not found'; end if;
  if v_uid is null or not public.can_edit_student(v_file.student_id) then raise exception 'Forbidden'; end if;

  select vt.id, vt.country_id, vt.visa_type, vt.docs_source_visa_type_id into v_visa
  from public.visa_types vt where vt.id = p_visa_type_id and vt.is_active = true;
  if not found then raise exception 'Visa type not found'; end if;

  select l.code into v_level_code from public.students s join public.levels l on l.id = s.level_id where s.id = v_file.student_id;

  update public.student_files
  set visa_type_id = v_visa.id, visa_type = v_visa.visa_type, country_id = v_visa.country_id, updated_at = now()
  where id = v_file.id;

  v_src_id := coalesce(v_visa.docs_source_visa_type_id, v_visa.id);
  insert into public.student_documents (student_id, student_file_id, document_type_id, year_label, is_required, needs_translation, status, note, origin)
  select v_file.student_id, v_file.id, vr.document_type_id, null,
    (public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, v_level_code) = 'required'),
    vr.needs_translation, 'missing', vr.notes, 'visa'
  from public.visa_requirements vr
  join public.document_types dt on dt.id = vr.document_type_id and dt.is_active = true
  where vr.visa_type_id = v_src_id
    and public.visa_requirement_level_mode(vr.applies_to, vr.applies_to_levels, v_level_code) <> 'skip'
  on conflict (student_file_id, document_type_id, year_label) do nothing;

  perform public.recompute_student_file_status(v_file.id);
end;
$$;

revoke all on function public.assign_visa_type_to_student_file(uuid, uuid) from public, anon;
grant execute on function public.assign_visa_type_to_student_file(uuid, uuid) to authenticated, service_role;

create or replace function public.safe_delete_document_type(p_document_type_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
begin
  if not (select public.is_admin()) then raise exception 'Forbidden'; end if;
  select code into v_code from public.document_types where id = p_document_type_id;
  if not found then raise exception 'Document type not found'; end if;

  if exists (select 1 from public.requirements where document_type_id = p_document_type_id)
     or exists (select 1 from public.base_requirements where document_type_id = p_document_type_id)
     or exists (select 1 from public.visa_requirements where document_type_id = p_document_type_id)
     or exists (select 1 from public.scholarship_requirements where document_type_id = p_document_type_id)
     or exists (select 1 from public.university_document_types where document_type_id = p_document_type_id)
     or exists (select 1 from public.student_documents where document_type_id = p_document_type_id)
     or exists (select 1 from public.application_documents where document_type_id = p_document_type_id) then
    raise exception 'Document type is in use and cannot be deleted';
  end if;

  delete from public.document_types where id = p_document_type_id;
  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (v_uid, 'document_types_update', 'document_types', p_document_type_id, jsonb_build_object('action', 'deleted_unused', 'code', v_code));
end;
$$;

revoke all on function public.safe_delete_document_type(uuid) from public, anon;
grant execute on function public.safe_delete_document_type(uuid) to authenticated, service_role;
