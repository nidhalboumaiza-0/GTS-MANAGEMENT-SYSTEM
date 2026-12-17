-- Module 3 review fixes:
-- 1. Enforce document_files existence in document status transition trigger.
-- 2. Guard must_change_password on profiles; allow clearing only via complete_password_change().
-- 3. Remove direct INSERT on activity_log; add allow-listed log_activity() RPC.

-- 1. Enforce original / translation file presence on status transitions
create or replace function public.enforce_document_status_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean := false;
  has_original boolean := false;
  has_translation boolean := false;
begin
  if new.status = old.status then
    return new;
  end if;

  if old.status = 'missing' and new.status = 'received' then
    allowed := true;
  elsif old.status = 'received' and new.status = 'validated' and not new.needs_translation then
    allowed := true;
  elsif old.status = 'received' and new.status = 'to_translate' and new.needs_translation then
    allowed := true;
  elsif old.status = 'received' and new.status = 'rejected' then
    allowed := true;
  elsif old.status = 'to_translate' and new.status = 'translated' then
    allowed := true;
  elsif old.status = 'translated' and new.status in ('validated', 'rejected') then
    allowed := true;
  elsif old.status = 'rejected' and new.status = 'received' then
    allowed := true;
  elsif old.status = 'validated' and new.status = 'rejected' then
    allowed := true;
  end if;

  if not allowed then
    raise exception 'Forbidden document status transition from % to % (needs_translation=%)',
      old.status, new.status, new.needs_translation;
  end if;

  if new.status = 'received' then
    select exists (
      select 1
      from public.document_files df
      where df.student_document_id = new.id
        and df.kind = 'original'
    ) into has_original;

    if not has_original then
      raise exception 'Document cannot become received without at least one original file';
    end if;
  end if;

  if new.status = 'translated' then
    select exists (
      select 1
      from public.document_files df
      where df.student_document_id = new.id
        and df.kind = 'translation'
    ) into has_translation;

    if not has_translation then
      raise exception 'Document cannot become translated without at least one translation file';
    end if;
  end if;

  if new.status = 'validated' and new.needs_translation then
    select exists (
      select 1
      from public.document_files df
      where df.student_document_id = new.id
        and df.kind = 'translation'
    ) into has_translation;

    if not has_translation then
      raise exception 'Document requiring translation cannot be validated without a translation file';
    end if;
  end if;

  if new.status <> 'rejected' then
    new.rejection_reason := null;
  end if;

  new.status_changed_at := now();
  return new;
end;
$$;

-- 2. Extend guard_profile_update to protect must_change_password
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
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
  return new;
end;
$$;

create or replace function public.complete_password_change()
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

  perform set_config('app.internal_password_change', 'on', true);
  update public.profiles
  set must_change_password = false,
      updated_at = now()
  where id = v_uid;
  perform set_config('app.internal_password_change', 'off', true);

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (v_uid, 'password_changed', 'profiles', v_uid, '{}'::jsonb);
end;
$$;

revoke all on function public.complete_password_change() from public;
grant execute on function public.complete_password_change() to authenticated;

-- 3. Remove direct INSERT policy on activity_log; add allow-listed log_activity()
drop policy if exists activity_log_insert_active_staff on public.activity_log;

create or replace function public.log_activity(
  p_action text,
  p_entity text,
  p_entity_id uuid default null,
  p_details jsonb default '{}'::jsonb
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

  if p_action not in ('file_download', 'file_view', 'export') then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_entity is null or btrim(p_entity) = '' then
    raise exception 'Entity is required';
  end if;

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (
    v_uid,
    p_action,
    btrim(p_entity),
    p_entity_id,
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_activity(text, text, uuid, jsonb) from public;
grant execute on function public.log_activity(text, text, uuid, jsonb) to authenticated;
