-- Stage 5: Database-enforced self-change guard, concurrency-safe last-admin guard,
-- explicit role-change audit log (before & after), and 'role_changed' notification type.

-- 1. Allow 'role_changed' in public.notifications.type while keeping all existing values.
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
    'role_changed'
  )
);

-- 2. Upgrade profile guard trigger: BEFORE UPDATE OR DELETE on public.profiles.
-- Enforces:
--   (a) transaction-scoped advisory lock on any role / is_active change or active-admin delete
--       so two concurrent demotions/disables/deletions can never leave zero active admins;
--   (b) self-change refusal when auth.uid() is present (role, is_active, delete);
--   (c) non-admin refusal when auth.uid() is present;
--   (d) last active admin protection for ALL callers, including service_role.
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

  -- UPDATE path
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

drop trigger if exists trg_guard_profile_update on public.profiles;
create trigger trg_guard_profile_update
  before update or delete on public.profiles
  for each row execute function public.guard_profile_update();

-- 3. Explicit role-change audit trigger capturing actor, target, old_role and new_role.
create or replace function public.log_profile_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    insert into public.activity_log (actor_id, action, entity, entity_id, details)
    values (
      (select auth.uid()),
      'staff_role_changed',
      'profiles',
      new.id,
      jsonb_build_object(
        'target_name', new.full_name,
        'old_role', old.role,
        'new_role', new.role
      )
    );
  end if;
  return new;
end;
$$;

revoke all on function public.log_profile_role_change() from public, anon, authenticated;
grant execute on function public.log_profile_role_change() to service_role;

drop trigger if exists trg_log_profile_role_change on public.profiles;
create trigger trg_log_profile_role_change
  after update of role on public.profiles
  for each row execute function public.log_profile_role_change();
