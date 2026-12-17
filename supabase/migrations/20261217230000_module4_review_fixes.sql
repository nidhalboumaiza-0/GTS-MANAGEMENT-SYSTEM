-- Module 4 review fixes: restrict complete_password_change() to service_role only

drop function if exists public.complete_password_change();

create or replace function public.complete_password_change(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target_user_id is null then
    raise exception 'Unauthorized';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = target_user_id
      and is_active = true
  ) then
    raise exception 'Unauthorized';
  end if;

  perform set_config('app.internal_password_change', 'on', true);
  update public.profiles
  set must_change_password = false,
      updated_at = now()
  where id = target_user_id;
  perform set_config('app.internal_password_change', 'off', true);

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (target_user_id, 'password_changed', 'profiles', target_user_id, '{}'::jsonb);
end;
$$;

revoke all on function public.complete_password_change(uuid) from public;
revoke all on function public.complete_password_change(uuid) from authenticated;
revoke all on function public.complete_password_change(uuid) from anon;
grant execute on function public.complete_password_change(uuid) to service_role;
