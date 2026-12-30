-- Stage 6 regression fixes caught by full suite:
-- 1. Restore must_change_password protection inside guard_profile_update() (Stage 5 regression).
-- 2. Update merge_universities() to match Stage 4 unique constraint (university_id, level_id, document_type_id).

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_other_admins integer;
  v_removing_active_admin boolean := false;
begin
  if tg_op = 'DELETE' then
    v_removing_active_admin := (old.role = 'admin' and old.is_active = true);
    if v_removing_active_admin then
      perform pg_advisory_xact_lock(hashtextextended('gts.profiles.active_admins_guard', 0));
    end if;

    if v_uid is not null and old.id = v_uid then
      raise exception 'Cannot delete your own account';
    end if;

    if v_removing_active_admin then
      select count(*) into v_other_admins
      from public.profiles
      where role = 'admin' and is_active = true and id <> old.id;
      if v_other_admins = 0 then
        raise exception 'Cannot remove the last active administrator';
      end if;
    end if;

    return old;
  end if;

  if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
    perform pg_advisory_xact_lock(hashtextextended('gts.profiles.active_admins_guard', 0));
  end if;

  if v_uid is not null then
    if old.id = v_uid then
      if new.role is distinct from old.role then
        raise exception 'Cannot change your own role';
      end if;
      if new.is_active is distinct from old.is_active then
        raise exception 'Cannot disable or enable your own account';
      end if;
    end if;

    if not (select public.is_admin()) then
      if new.role is distinct from old.role then
        raise exception 'Only admins can change profile role';
      end if;
      if new.is_active is distinct from old.is_active then
        raise exception 'Only admins can change profile active state';
      end if;
      if new.must_change_password is distinct from old.must_change_password
         and coalesce(current_setting('app.internal_password_change', true), '') <> 'on' then
        raise exception 'Use complete_password_change() to clear must_change_password';
      end if;
    end if;
  end if;

  v_removing_active_admin := (
    old.role = 'admin'
    and old.is_active = true
    and (new.role <> 'admin' or new.is_active = false)
  );
  if v_removing_active_admin then
    select count(*) into v_other_admins
    from public.profiles
    where role = 'admin' and is_active = true and id <> old.id;
    if v_other_admins = 0 then
      raise exception 'Cannot remove the last active administrator';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.merge_universities(
  p_source_id uuid,
  p_target_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_name text;
  v_target_name text;
begin
  if not (select public.is_admin()) then
    raise exception 'Only admins can merge universities';
  end if;

  if p_source_id = p_target_id then
    raise exception 'Source and target universities must differ';
  end if;

  select name into v_source_name from public.universities where id = p_source_id;
  select name into v_target_name from public.universities where id = p_target_id;
  if v_source_name is null or v_target_name is null then
    raise exception 'University not found';
  end if;

  insert into public.university_levels (university_id, level_id)
  select p_target_id, ul.level_id
  from public.university_levels ul
  where ul.university_id = p_source_id
  on conflict (university_id, level_id) do nothing;

  insert into public.university_study_fields (university_id, study_field_id, source_label)
  select p_target_id, uf.study_field_id, uf.source_label
  from public.university_study_fields uf
  where uf.university_id = p_source_id
  on conflict (university_id, study_field_id) do nothing;

  insert into public.university_document_types (
    university_id, level_id, document_type_id, needs_translation, note, sort_order, verified_by, verified_at
  )
  select
    p_target_id, ud.level_id, ud.document_type_id, ud.needs_translation, ud.note, ud.sort_order, ud.verified_by, ud.verified_at
  from public.university_document_types ud
  where ud.university_id = p_source_id
  on conflict (university_id, level_id, document_type_id) do nothing;

  insert into public.university_favourites (university_id, user_id, created_at)
  select p_target_id, fv.user_id, fv.created_at
  from public.university_favourites fv
  where fv.university_id = p_source_id
  on conflict (university_id, user_id) do nothing;

  update public.university_programs
  set university_id = p_target_id, updated_at = now()
  where university_id = p_source_id;

  update public.applications a
  set university_id = p_target_id, updated_at = now()
  where a.university_id = p_source_id
    and not exists (
      select 1 from public.applications b
      where b.student_id = a.student_id
        and b.university_id = p_target_id
        and b.program_id is not distinct from a.program_id
    );

  update public.applications
  set platform_id = p_target_id, updated_at = now()
  where platform_id = p_source_id;

  update public.university_reports
  set university_id = p_target_id, updated_at = now()
  where university_id = p_source_id;

  update public.universities
  set is_active = false,
      source_key = null,
      updated_at = now()
  where id = p_source_id;

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'university_merge',
    'universities',
    p_target_id,
    jsonb_build_object(
      'source_id', p_source_id,
      'source_name', v_source_name,
      'target_id', p_target_id,
      'target_name', v_target_name
    )
  );
end;
$$;
