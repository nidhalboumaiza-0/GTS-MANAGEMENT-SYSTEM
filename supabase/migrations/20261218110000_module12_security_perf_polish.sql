-- Module 12: Security & performance advisor fixes (covering FK indexes, initplan auth.uid(), policy split, copy_requirements lint cleanup)

-- 1. Missing covering foreign-key indexes
create index if not exists idx_requirements_level on public.requirements (level_id);
create index if not exists idx_study_fields_parent on public.study_fields (parent_id);
create index if not exists idx_universities_created_by on public.universities (created_by);
create index if not exists idx_university_programs_study_field on public.university_programs (study_field_id);
create index if not exists idx_university_programs_level on public.university_programs (level_id);
create index if not exists idx_university_doc_types_doc_type on public.university_document_types (document_type_id);
create index if not exists idx_university_reports_university on public.university_reports (university_id);
create index if not exists idx_university_reports_reported_by on public.university_reports (reported_by);
create index if not exists idx_university_reports_handled_by on public.university_reports (handled_by);
create index if not exists idx_applications_platform on public.applications (platform_id);
create index if not exists idx_applications_created_by on public.applications (created_by);
create index if not exists idx_application_documents_doc_type on public.application_documents (document_type_id);
create index if not exists idx_application_fees_paid_by on public.application_fees (paid_by);
create index if not exists idx_application_fees_recorded_by on public.application_fees (recorded_by);
create index if not exists idx_student_payments_recorded_by on public.student_payments (recorded_by);
create index if not exists idx_visa_types_docs_source on public.visa_types (docs_source_visa_type_id);
create index if not exists idx_visa_requirements_doc_type on public.visa_requirements (document_type_id);
create index if not exists idx_scholarship_requirements_doc_type on public.scholarship_requirements (document_type_id);
create index if not exists idx_vs_reports_visa_type on public.visa_scholarship_reports (visa_type_id);
create index if not exists idx_vs_reports_scholarship on public.visa_scholarship_reports (scholarship_id);
create index if not exists idx_vs_reports_reported_by on public.visa_scholarship_reports (reported_by);
create index if not exists idx_vs_reports_handled_by on public.visa_scholarship_reports (handled_by);
create index if not exists idx_student_files_country on public.student_files (country_id);
create index if not exists idx_student_files_visa_type on public.student_files (visa_type_id);
create index if not exists idx_student_files_scholarship on public.student_files (scholarship_id);
create index if not exists idx_student_files_created_by on public.student_files (created_by);

-- 2. Fix auth_rls_initplan on visa_scholarship_reports insert policy
drop policy if exists vs_reports_insert_staff on public.visa_scholarship_reports;
create policy vs_reports_insert_staff
  on public.visa_scholarship_reports for insert
  to authenticated
  with check (public.is_active_staff() and reported_by = (select auth.uid()));

-- 3. Remove overlapping FOR ALL policies on reference tables (already have *_select_active_staff)
drop policy if exists visa_types_manage_admin on public.visa_types;
create policy visa_types_insert_admin on public.visa_types for insert to authenticated with check (public.is_admin());
create policy visa_types_update_admin on public.visa_types for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy visa_types_delete_admin on public.visa_types for delete to authenticated using (public.is_admin());

drop policy if exists visa_requirements_manage_admin on public.visa_requirements;
create policy visa_requirements_insert_admin on public.visa_requirements for insert to authenticated with check (public.is_admin());
create policy visa_requirements_update_admin on public.visa_requirements for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy visa_requirements_delete_admin on public.visa_requirements for delete to authenticated using (public.is_admin());

drop policy if exists scholarships_manage_admin on public.scholarships;
create policy scholarships_insert_admin on public.scholarships for insert to authenticated with check (public.is_admin());
create policy scholarships_update_admin on public.scholarships for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy scholarships_delete_admin on public.scholarships for delete to authenticated using (public.is_admin());

drop policy if exists scholarship_requirements_manage_admin on public.scholarship_requirements;
create policy scholarship_requirements_insert_admin on public.scholarship_requirements for insert to authenticated with check (public.is_admin());
create policy scholarship_requirements_update_admin on public.scholarship_requirements for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy scholarship_requirements_delete_admin on public.scholarship_requirements for delete to authenticated using (public.is_admin());

-- 4. Remove unused v_target variable in copy_requirements (flagged by supabase db lint)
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
