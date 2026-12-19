-- Module 15B: University contacts, catalog suggestions, AI audit extensions, and settings

-- 1. Deprecate legacy contact columns on universities (kept for backward compatibility)
comment on column public.universities.contact_email is '@deprecated Migrated to public.university_contacts; kept temporarily for compatibility.';
comment on column public.universities.phone is '@deprecated Migrated to public.university_contacts; kept temporarily for compatibility.';

-- 2. University contacts table
create table if not exists public.university_contacts (
  id uuid primary key default gen_random_uuid(),
  university_id uuid references public.universities(id) on delete cascade,
  scholarship_id uuid references public.scholarships(id) on delete cascade,
  country_id uuid references public.countries(id) on delete cascade,
  office text,
  person_name text,
  role text,
  email text,
  phone text,
  email_domain text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  times_seen integer not null default 1 check (times_seen >= 1),
  source_email_id uuid references public.emails(id) on delete set null,
  created_by_ai boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_university_contacts_target check (num_nonnulls(university_id, scholarship_id, country_id) >= 1)
);

create unique index if not exists university_contacts_univ_email_uidx
  on public.university_contacts (university_id, lower(email))
  where university_id is not null and email is not null;

create index if not exists university_contacts_univ_active_idx
  on public.university_contacts (university_id, is_active, last_seen_at desc);

create trigger set_university_contacts_updated_at
  before update on public.university_contacts
  for each row execute function public.set_updated_at();

create or replace function public.protect_university_contacts_ai_flag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' then
    if new.created_by_ai is distinct from old.created_by_ai then
      raise exception 'Cannot modify created_by_ai flag';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_protect_university_contacts_ai_flag
  before update on public.university_contacts
  for each row execute function public.protect_university_contacts_ai_flag();

alter table public.university_contacts enable row level security;

create policy university_contacts_select_staff
  on public.university_contacts
  for select
  to authenticated
  using (public.is_active_staff());

create policy university_contacts_insert_admin
  on public.university_contacts
  for insert
  to authenticated
  with check (public.is_admin() and created_by_ai = false);

create policy university_contacts_update_admin
  on public.university_contacts
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy university_contacts_delete_admin
  on public.university_contacts
  for delete
  to authenticated
  using (public.is_admin());

-- Migrate existing universities.contact_email / phone cleanly
insert into public.university_contacts (
  university_id,
  office,
  email,
  phone,
  email_domain,
  created_by_ai,
  times_seen,
  is_active
)
select
  u.id,
  'general',
  nullif(btrim(u.contact_email), ''),
  nullif(btrim(u.phone), ''),
  case
    when position('@' in coalesce(u.contact_email, '')) > 0
      then lower(split_part(btrim(u.contact_email), '@', 2))
    else null
  end,
  false,
  1,
  true
from public.universities u
where (nullif(btrim(u.contact_email), '') is not null or nullif(btrim(u.phone), '') is not null)
  and not exists (
    select 1 from public.university_contacts uc
     where uc.university_id = u.id
       and (
         (u.contact_email is not null and lower(uc.email) = lower(btrim(u.contact_email)))
         or (u.contact_email is null and uc.phone = btrim(u.phone))
       )
  );

-- 3. Catalog suggestions table
create table if not exists public.catalog_suggestions (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('university', 'program', 'scholarship', 'visa_rule')),
  entity_id uuid not null,
  field text not null check (char_length(btrim(field)) > 0),
  old_value jsonb,
  new_value jsonb not null,
  new_value_hash text generated always as (md5(new_value::text)) stored,
  status text not null default 'pending' check (status in ('pending', 'conflict', 'accepted', 'refused')),
  times_seen integer not null default 1 check (times_seen >= 1),
  source_email_ids uuid[] not null default '{}',
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists catalog_suggestions_dedupe_uidx
  on public.catalog_suggestions (entity_type, entity_id, field, new_value_hash);

create index if not exists catalog_suggestions_status_idx
  on public.catalog_suggestions (status, created_at desc);

create index if not exists catalog_suggestions_entity_idx
  on public.catalog_suggestions (entity_type, entity_id)
  where status in ('pending', 'conflict');

create trigger set_catalog_suggestions_updated_at
  before update on public.catalog_suggestions
  for each row execute function public.set_updated_at();

alter table public.catalog_suggestions enable row level security;

create policy catalog_suggestions_select_staff
  on public.catalog_suggestions
  for select
  to authenticated
  using (public.is_active_staff());

create policy catalog_suggestions_update_admin
  on public.catalog_suggestions
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Seed catalog_website_check_enabled setting (false by default)
insert into public.app_settings (key, value)
values ('catalog_website_check_enabled', 'false'::jsonb)
on conflict (key) do nothing;

-- 5. Extend email_ai_changes for catalog entities & nullable student_id + update undo_email_ai_change
alter table public.email_ai_changes
  alter column student_id drop not null;

do $$
declare
  v_conname text;
begin
  for v_conname in
    select c.conname
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public'
       and t.relname = 'email_ai_changes'
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) like '%entity%'
  loop
    execute format('alter table public.email_ai_changes drop constraint %I', v_conname);
  end loop;
end;
$$;

alter table public.email_ai_changes
  add constraint email_ai_changes_entity_check
  check (entity in ('applications', 'student_tasks', 'student_files', 'university_contacts', 'universities'));

drop policy if exists email_ai_changes_select_active_staff on public.email_ai_changes;
create policy email_ai_changes_select_active_staff
  on public.email_ai_changes
  for select
  to authenticated
  using (
    public.is_active_staff()
    and (
      student_id is null
      or exists (select 1 from public.students s where s.id = email_ai_changes.student_id)
    )
  );

create or replace function public.undo_email_ai_change(p_change_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_change record;
  v_student_name text;
  v_prev_status text;
  v_after_status text;
  v_current_app_status text;
  v_prev_note text;
  v_contact record;
  v_added_domain text;
  v_univ_domains text[];
begin
  if v_uid is null or not public.is_active_staff() then
    raise exception 'Forbidden';
  end if;

  select * into v_change
    from public.email_ai_changes c
   where c.id = p_change_id
     for update;

  if v_change.id is null then
    raise exception 'AI change not found';
  end if;

  if v_change.entity in ('applications', 'student_tasks', 'student_files') then
    if v_change.student_id is null or not public.can_edit_student(v_change.student_id) then
      raise exception 'Forbidden';
    end if;
  else
    if not public.is_admin()
       and (v_change.student_id is null or not public.can_edit_student(v_change.student_id)) then
      raise exception 'Forbidden';
    end if;
  end if;

  if v_change.undone_at is not null then
    return jsonb_build_object('already_undone', true, 'id', v_change.id);
  end if;

  if v_change.student_id is not null then
    select btrim(s.first_name || ' ' || s.last_name) into v_student_name
      from public.students s where s.id = v_change.student_id;
  end if;

  if v_change.entity = 'applications' and v_change.field = 'status' then
    v_prev_status := v_change.before_value #>> '{}';
    v_after_status := v_change.after_value #>> '{}';

    select a.status into v_current_app_status
      from public.applications a
     where a.id = v_change.entity_id
       for update;

    if v_current_app_status is distinct from v_after_status then
      raise exception 'Changed since AI update';
    end if;

    if v_prev_status is not null then
      perform set_config('app.skip_app_audit', '1', true);
      update public.applications
         set status = v_prev_status
       where id = v_change.entity_id;
      perform set_config('app.skip_app_audit', '0', true);
    end if;

  elsif v_change.entity = 'student_files' and v_change.field = 'ai_status_note' then
    v_prev_note := case when v_change.before_value is null or jsonb_typeof(v_change.before_value) = 'null'
                        then null
                        else v_change.before_value #>> '{}' end;
    update public.student_files
       set ai_status_note = v_prev_note
     where id = v_change.entity_id;

  elsif v_change.entity = 'student_tasks' then
    delete from public.student_tasks
     where id = v_change.entity_id
       and student_id = v_change.student_id;

  elsif v_change.entity = 'university_contacts' and v_change.field = 'created' then
    select id, is_active, created_by_ai into v_contact
      from public.university_contacts
     where id = v_change.entity_id
       for update;
    if v_contact.id is null or not v_contact.is_active or not v_contact.created_by_ai then
      raise exception 'Changed since AI update';
    end if;
    delete from public.university_contacts where id = v_change.entity_id;

  elsif v_change.entity = 'universities' and v_change.field = 'email_domains' then
    v_added_domain := v_change.after_value #>> '{}';
    select email_domains into v_univ_domains
      from public.universities
     where id = v_change.entity_id
       for update;
    if v_added_domain is null or not (v_added_domain = any(coalesce(v_univ_domains, '{}'))) then
      raise exception 'Changed since AI update';
    end if;
    update public.universities
       set email_domains = array_remove(email_domains, v_added_domain)
     where id = v_change.entity_id;
  end if;

  update public.email_ai_changes
     set undone_by = v_uid,
         undone_at = now()
   where id = v_change.id;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    v_uid,
    'email_ai_undone',
    v_change.entity,
    v_change.entity_id,
    v_change.student_id,
    jsonb_build_object(v_change.field, jsonb_build_object('before', v_change.after_value, 'after', v_change.before_value)),
    jsonb_build_object(
      'email_id', v_change.email_id,
      'ai_change_id', v_change.id,
      'student_name', v_student_name,
      'undone_entity', v_change.entity,
      'undone_field', v_change.field
    )
  );

  return jsonb_build_object('ok', true, 'id', v_change.id);
end;
$$;

revoke all on function public.undo_email_ai_change(uuid) from public, anon;
grant execute on function public.undo_email_ai_change(uuid) to authenticated;

-- 6. Extend log_activity allow-list for catalog contacts & suggestion decisions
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
    raise exception 'Forbidden';
  end if;

  if p_action not in (
    'file_download',
    'file_view',
    'fee_receipt_view',
    'fee_receipt_download',
    'export',
    'sign_in',
    'sign_out',
    'password_changed',
    'password_reset',
    'university_import',
    'university_merge',
    'document_file_reused',
    'document_year_added',
    'visa_scholarship_reported',
    'student_photo_added',
    'student_photo_updated',
    'student_photo_deleted',
    'ai_budget_warning_80',
    'ai_budget_paused_100',
    'ai_budget_resumed',
    'email_assigned',
    'email_sync_run',
    'email_retention_pruned',
    'email_attachment_viewed',
    'email_ai_undone',
    'email_ai_accepted',
    'email_ai_dismissed',
    'student_task_created',
    'student_task_completed',
    'student_task_reopened',
    'student_task_deleted',
    'catalog_contact_added',
    'catalog_contact_updated',
    'catalog_contact_deactivated',
    'catalog_suggestion_accepted',
    'catalog_suggestion_refused'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_action in (
    'university_import',
    'university_merge',
    'ai_budget_resumed',
    'email_assigned',
    'email_sync_run',
    'email_retention_pruned',
    'catalog_contact_added',
    'catalog_contact_updated',
    'catalog_contact_deactivated',
    'catalog_suggestion_accepted',
    'catalog_suggestion_refused'
  ) and not public.is_admin() then
    raise exception 'Only admins can log %', p_action;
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
