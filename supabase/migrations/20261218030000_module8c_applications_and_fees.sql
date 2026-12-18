-- Module 8C: Student applications, application documents, agency fees, and student payments

-- 1. Tables
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  university_id uuid not null references public.universities(id) on delete restrict,
  program_id uuid references public.university_programs(id) on delete set null,
  platform_id uuid references public.universities(id) on delete set null,
  applied_on date not null default (now() at time zone 'Africa/Tunis')::date,
  is_free boolean not null default true,
  expected_fee_amount integer check (expected_fee_amount is null or expected_fee_amount >= 0),
  expected_fee_currency text check (expected_fee_currency is null or expected_fee_currency ~ '^[A-Z]{3}$'),
  status text not null default 'preparing' check (status in ('preparing', 'submitted', 'accepted', 'refused', 'withdrawn')),
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_student_univ_program_unique unique nulls not distinct (student_id, university_id, program_id),
  constraint applications_fee_consistency check (
    (is_free = true and expected_fee_amount is null and expected_fee_currency is null)
    or (is_free = false and expected_fee_amount is not null and expected_fee_amount >= 0 and expected_fee_currency is not null)
  )
);

create table public.application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  document_type_id uuid not null references public.document_types(id) on delete restrict,
  sent_on date not null default (now() at time zone 'Africa/Tunis')::date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (application_id, document_type_id)
);

create table public.application_fees (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  amount integer not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  paid_on date not null default (now() at time zone 'Africa/Tunis')::date,
  paid_by uuid references public.profiles(id) on delete set null,
  receipt_path text,
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.student_payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  amount integer not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  received_on date not null default (now() at time zone 'Africa/Tunis')::date,
  note text,
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Indexes
create index idx_applications_student on public.applications (student_id, applied_on desc, created_at desc);
create index idx_applications_university on public.applications (university_id, status);
create index idx_applications_program on public.applications (program_id) where program_id is not null;
create index idx_application_documents_app on public.application_documents (application_id);
create index idx_application_fees_app on public.application_fees (application_id);
create index idx_application_fees_student on public.application_fees (student_id, paid_on desc);
create index idx_student_payments_student on public.student_payments (student_id, received_on desc);

-- 3. updated_at triggers
create trigger set_applications_updated_at before update on public.applications for each row execute function public.set_updated_at();
create trigger set_application_documents_updated_at before update on public.application_documents for each row execute function public.set_updated_at();
create trigger set_application_fees_updated_at before update on public.application_fees for each row execute function public.set_updated_at();
create trigger set_student_payments_updated_at before update on public.student_payments for each row execute function public.set_updated_at();

-- 4. Referential integrity triggers
create or replace function public.before_application_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.program_id is not null then
    if not exists (
      select 1 from public.university_programs p
      where p.id = new.program_id and p.university_id = new.university_id
    ) then
      raise exception 'Selected program does not belong to the selected university';
    end if;
  end if;

  if new.platform_id is not null then
    if not exists (
      select 1 from public.universities u
      where u.id = new.platform_id and u.kind = 'platform'
    ) then
      raise exception 'Selected platform must be a catalog platform entry';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_before_application_write
  before insert or update on public.applications
  for each row execute function public.before_application_write();

create or replace function public.before_application_fee_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.applications a
    where a.id = new.application_id and a.student_id = new.student_id
  ) then
    raise exception 'Application fee student_id must match application student_id';
  end if;
  return new;
end;
$$;

create trigger trg_before_application_fee_write
  before insert or update on public.application_fees
  for each row execute function public.before_application_fee_write();

-- 5. Update merge_universities to also move applications cleanly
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
  if not public.is_admin() then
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

  insert into public.university_document_types (university_id, document_type_id, needs_translation)
  select p_target_id, ud.document_type_id, ud.needs_translation
  from public.university_document_types ud
  where ud.university_id = p_source_id
  on conflict (university_id, document_type_id) do nothing;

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

-- 6. RLS on Module 8C tables (applications follow student edit rights)
alter table public.applications enable row level security;
alter table public.application_documents enable row level security;
alter table public.application_fees enable row level security;
alter table public.student_payments enable row level security;

create policy applications_select_staff on public.applications for select to authenticated using (public.is_active_staff());
create policy applications_insert_authorized on public.applications for insert to authenticated with check (public.can_edit_student(student_id));
create policy applications_update_authorized on public.applications for update to authenticated using (public.can_edit_student(student_id)) with check (public.can_edit_student(student_id));
create policy applications_delete_authorized on public.applications for delete to authenticated using (public.can_edit_student(student_id));

create policy application_documents_select_staff on public.application_documents for select to authenticated using (public.is_active_staff());
create policy application_documents_insert_authorized on public.application_documents for insert to authenticated with check (
  exists (select 1 from public.applications a where a.id = application_id and public.can_edit_student(a.student_id))
);
create policy application_documents_update_authorized on public.application_documents for update to authenticated using (
  exists (select 1 from public.applications a where a.id = application_id and public.can_edit_student(a.student_id))
) with check (
  exists (select 1 from public.applications a where a.id = application_id and public.can_edit_student(a.student_id))
);
create policy application_documents_delete_authorized on public.application_documents for delete to authenticated using (
  exists (select 1 from public.applications a where a.id = application_id and public.can_edit_student(a.student_id))
);

create policy application_fees_select_staff on public.application_fees for select to authenticated using (public.is_active_staff());
create policy application_fees_insert_authorized on public.application_fees for insert to authenticated with check (public.can_edit_student(student_id));
create policy application_fees_update_authorized on public.application_fees for update to authenticated using (public.can_edit_student(student_id)) with check (public.can_edit_student(student_id));
create policy application_fees_delete_authorized on public.application_fees for delete to authenticated using (public.can_edit_student(student_id));

create policy student_payments_select_staff on public.student_payments for select to authenticated using (public.is_active_staff());
create policy student_payments_insert_authorized on public.student_payments for insert to authenticated with check (public.can_edit_student(student_id));
create policy student_payments_update_authorized on public.student_payments for update to authenticated using (public.can_edit_student(student_id)) with check (public.can_edit_student(student_id));
create policy student_payments_delete_authorized on public.student_payments for delete to authenticated using (public.can_edit_student(student_id));

-- 7. Storage policies for student-files including {student_id}/fees/{application_fee_id}/{uuid}.{ext}
create or replace function public.is_valid_fee_receipt_path(object_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select object_name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/fees/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpe?g|png)$';
$$;

create or replace function public.can_read_student_bucket_object(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_active_staff() then
    return false;
  end if;
  return public.is_valid_student_file_path(object_name)
      or public.is_valid_fee_receipt_path(object_name);
end;
$$;

create or replace function public.can_write_student_bucket_object(
  object_name text,
  check_parent boolean default true
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts text[];
  v_student_id uuid;
  v_second_id uuid;
begin
  if public.is_valid_student_file_path(object_name) then
    v_parts := string_to_array(object_name, '/');
    v_student_id := v_parts[1]::uuid;
    if not public.can_edit_student(v_student_id) then
      return false;
    end if;
    if not check_parent then
      return true;
    end if;
    v_second_id := v_parts[2]::uuid;
    return exists (
      select 1 from public.student_documents sd
      where sd.id = v_second_id and sd.student_id = v_student_id
    );
  end if;

  if public.is_valid_fee_receipt_path(object_name) then
    v_parts := string_to_array(object_name, '/');
    v_student_id := v_parts[1]::uuid;
    if not public.can_edit_student(v_student_id) then
      return false;
    end if;
    if not check_parent then
      return true;
    end if;
    v_second_id := v_parts[3]::uuid;
    return exists (
      select 1 from public.application_fees af
      where af.id = v_second_id and af.student_id = v_student_id
    );
  end if;

  return false;
end;
$$;

drop policy if exists student_files_select_active_staff on storage.objects;
drop policy if exists student_files_insert_authorized on storage.objects;
drop policy if exists student_files_update_authorized on storage.objects;
drop policy if exists student_files_delete_authorized on storage.objects;

create policy student_files_select_active_staff
  on storage.objects for select to authenticated
  using (bucket_id = 'student-files' and public.can_read_student_bucket_object(name));

create policy student_files_insert_authorized
  on storage.objects for insert to authenticated
  with check (bucket_id = 'student-files' and public.can_write_student_bucket_object(name, true));

create policy student_files_update_authorized
  on storage.objects for update to authenticated
  using (bucket_id = 'student-files' and public.can_write_student_bucket_object(name, false))
  with check (bucket_id = 'student-files' and public.can_write_student_bucket_object(name, true));

create policy student_files_delete_authorized
  on storage.objects for delete to authenticated
  using (bucket_id = 'student-files' and public.can_write_student_bucket_object(name, false));

-- 8. Extend log_activity() allow-list for fee receipts
drop function if exists public.log_activity(text, text, uuid, jsonb, uuid);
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
    'fee_receipt_view',
    'fee_receipt_download',
    'export',
    'sign_in',
    'sign_out',
    'password_changed',
    'password_reset',
    'university_import',
    'university_merge'
  ) then
    raise exception 'Invalid activity_log action: %', p_action;
  end if;

  if p_action in ('university_import', 'university_merge') and not public.is_admin() then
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

-- 9. Activity triggers for applications, fees, and student payments (with before/after values)
create or replace function public.log_applications_activity_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_action text;
  v_student_id uuid;
  v_student_name text;
  v_univ_name text;
  v_prog_name text;
  v_changes jsonb := '{}'::jsonb;
  v_details jsonb := '{}'::jsonb;
begin
  if tg_table_name = 'applications' then
    v_student_id := coalesce(new.student_id, old.student_id);
    select btrim(s.first_name || ' ' || s.last_name) into v_student_name from public.students s where s.id = v_student_id;
    select u.name into v_univ_name from public.universities u where u.id = coalesce(new.university_id, old.university_id);
    if coalesce(new.program_id, old.program_id) is not null then
      select p.name into v_prog_name from public.university_programs p where p.id = coalesce(new.program_id, old.program_id);
    end if;

    v_details := jsonb_build_object(
      'student_name', v_student_name,
      'university_id', coalesce(new.university_id, old.university_id),
      'university_name', v_univ_name,
      'program_id', coalesce(new.program_id, old.program_id),
      'program_name', v_prog_name,
      'status', coalesce(new.status, old.status)
    );

    if tg_op = 'INSERT' then
      v_action := 'application_created';
      v_changes := jsonb_build_object(
        'status', jsonb_build_object('before', null, 'after', new.status),
        'applied_on', jsonb_build_object('before', null, 'after', new.applied_on),
        'is_free', jsonb_build_object('before', null, 'after', new.is_free)
      );
      if new.expected_fee_amount is not null then
        v_changes := v_changes || jsonb_build_object(
          'expected_fee_amount', jsonb_build_object('before', null, 'after', new.expected_fee_amount),
          'expected_fee_currency', jsonb_build_object('before', null, 'after', new.expected_fee_currency)
        );
      end if;
    elsif tg_op = 'UPDATE' then
      if old.status is distinct from new.status then
        v_changes := v_changes || jsonb_build_object('status', jsonb_build_object('before', old.status, 'after', new.status));
      end if;
      if old.program_id is distinct from new.program_id then
        v_changes := v_changes || jsonb_build_object('program_id', jsonb_build_object('before', old.program_id, 'after', new.program_id));
      end if;
      if old.platform_id is distinct from new.platform_id then
        v_changes := v_changes || jsonb_build_object('platform_id', jsonb_build_object('before', old.platform_id, 'after', new.platform_id));
      end if;
      if old.applied_on is distinct from new.applied_on then
        v_changes := v_changes || jsonb_build_object('applied_on', jsonb_build_object('before', old.applied_on, 'after', new.applied_on));
      end if;
      if old.is_free is distinct from new.is_free then
        v_changes := v_changes || jsonb_build_object('is_free', jsonb_build_object('before', old.is_free, 'after', new.is_free));
      end if;
      if old.expected_fee_amount is distinct from new.expected_fee_amount then
        v_changes := v_changes || jsonb_build_object('expected_fee_amount', jsonb_build_object('before', old.expected_fee_amount, 'after', new.expected_fee_amount));
      end if;
      if old.expected_fee_currency is distinct from new.expected_fee_currency then
        v_changes := v_changes || jsonb_build_object('expected_fee_currency', jsonb_build_object('before', old.expected_fee_currency, 'after', new.expected_fee_currency));
      end if;
      if old.note is distinct from new.note then
        v_changes := v_changes || jsonb_build_object('note', jsonb_build_object('before', old.note, 'after', new.note));
      end if;
      if v_changes = '{}'::jsonb then
        return new;
      end if;
      v_action := case when old.status is distinct from new.status then 'application_status_changed' else 'application_updated' end;
      v_details := v_details || jsonb_build_object('old_status', old.status, 'new_status', new.status);
    elsif tg_op = 'DELETE' then
      v_action := 'application_deleted';
      v_changes := jsonb_build_object('status', jsonb_build_object('before', old.status, 'after', null));
    end if;

    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (v_actor, v_action, 'applications', coalesce(new.id, old.id), v_student_id, v_changes, v_details);

  elsif tg_table_name = 'application_fees' then
    v_student_id := coalesce(new.student_id, old.student_id);
    select btrim(s.first_name || ' ' || s.last_name) into v_student_name from public.students s where s.id = v_student_id;
    select u.name into v_univ_name
    from public.applications a
    join public.universities u on u.id = a.university_id
    where a.id = coalesce(new.application_id, old.application_id);

    v_details := jsonb_build_object(
      'student_name', v_student_name,
      'application_id', coalesce(new.application_id, old.application_id),
      'university_name', v_univ_name,
      'amount', coalesce(new.amount, old.amount),
      'currency', coalesce(new.currency, old.currency),
      'paid_on', coalesce(new.paid_on, old.paid_on)
    );

    if tg_op = 'INSERT' then
      v_action := 'application_fee_recorded';
      v_changes := jsonb_build_object(
        'amount', jsonb_build_object('before', null, 'after', new.amount),
        'currency', jsonb_build_object('before', null, 'after', new.currency),
        'paid_on', jsonb_build_object('before', null, 'after', new.paid_on)
      );
    elsif tg_op = 'UPDATE' then
      if old.amount is distinct from new.amount then
        v_changes := v_changes || jsonb_build_object('amount', jsonb_build_object('before', old.amount, 'after', new.amount));
      end if;
      if old.currency is distinct from new.currency then
        v_changes := v_changes || jsonb_build_object('currency', jsonb_build_object('before', old.currency, 'after', new.currency));
      end if;
      if old.paid_on is distinct from new.paid_on then
        v_changes := v_changes || jsonb_build_object('paid_on', jsonb_build_object('before', old.paid_on, 'after', new.paid_on));
      end if;
      if (old.receipt_path is not null) is distinct from (new.receipt_path is not null) then
        v_changes := v_changes || jsonb_build_object('receipt_attached', jsonb_build_object('before', old.receipt_path is not null, 'after', new.receipt_path is not null));
      end if;
      if v_changes = '{}'::jsonb then
        return new;
      end if;
      v_action := 'application_fee_updated';
    elsif tg_op = 'DELETE' then
      v_action := 'application_fee_deleted';
      v_changes := jsonb_build_object(
        'amount', jsonb_build_object('before', old.amount, 'after', null),
        'currency', jsonb_build_object('before', old.currency, 'after', null)
      );
    end if;

    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (v_actor, v_action, 'application_fees', coalesce(new.id, old.id), v_student_id, v_changes, v_details);

  elsif tg_table_name = 'student_payments' then
    v_student_id := coalesce(new.student_id, old.student_id);
    select btrim(s.first_name || ' ' || s.last_name) into v_student_name from public.students s where s.id = v_student_id;

    v_details := jsonb_build_object(
      'student_name', v_student_name,
      'amount', coalesce(new.amount, old.amount),
      'currency', coalesce(new.currency, old.currency),
      'received_on', coalesce(new.received_on, old.received_on)
    );

    if tg_op = 'INSERT' then
      v_action := 'student_payment_recorded';
      v_changes := jsonb_build_object(
        'amount', jsonb_build_object('before', null, 'after', new.amount),
        'currency', jsonb_build_object('before', null, 'after', new.currency),
        'received_on', jsonb_build_object('before', null, 'after', new.received_on)
      );
    elsif tg_op = 'UPDATE' then
      if old.amount is distinct from new.amount then
        v_changes := v_changes || jsonb_build_object('amount', jsonb_build_object('before', old.amount, 'after', new.amount));
      end if;
      if old.currency is distinct from new.currency then
        v_changes := v_changes || jsonb_build_object('currency', jsonb_build_object('before', old.currency, 'after', new.currency));
      end if;
      if old.received_on is distinct from new.received_on then
        v_changes := v_changes || jsonb_build_object('received_on', jsonb_build_object('before', old.received_on, 'after', new.received_on));
      end if;
      if old.note is distinct from new.note then
        v_changes := v_changes || jsonb_build_object('note', jsonb_build_object('before', old.note, 'after', new.note));
      end if;
      if v_changes = '{}'::jsonb then
        return new;
      end if;
      v_action := 'student_payment_updated';
    elsif tg_op = 'DELETE' then
      v_action := 'student_payment_deleted';
      v_changes := jsonb_build_object(
        'amount', jsonb_build_object('before', old.amount, 'after', null),
        'currency', jsonb_build_object('before', old.currency, 'after', null)
      );
    end if;

    insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
    values (v_actor, v_action, 'student_payments', coalesce(new.id, old.id), v_student_id, v_changes, v_details);
  end if;

  return coalesce(new, old);
end;
$$;

create trigger trg_log_applications after insert or update or delete on public.applications for each row execute function public.log_applications_activity_event();
create trigger trg_log_application_fees after insert or update or delete on public.application_fees for each row execute function public.log_applications_activity_event();
create trigger trg_log_student_payments after insert or update or delete on public.student_payments for each row execute function public.log_applications_activity_event();
