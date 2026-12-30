-- Stage 4: Extend university_document_types with per-level structured required documents
-- (level_id, note, sort_order, verified_by, verified_at) + admin save RPC.

alter table public.university_document_types
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists level_id uuid references public.levels(id) on delete cascade,
  add column if not exists note text,
  add column if not exists sort_order integer not null default 0,
  add column if not exists verified_by uuid references public.profiles(id) on delete set null,
  add column if not exists verified_at timestamptz;

update public.university_document_types set id = gen_random_uuid() where id is null;
alter table public.university_document_types alter column id set not null;

-- Replace old (university_id, document_type_id) PK with id PK + unique (university_id, level_id, document_type_id)
alter table public.university_document_types drop constraint if exists university_document_types_pkey;
alter table public.university_document_types add constraint university_document_types_pkey primary key (id);

alter table public.university_document_types
  drop constraint if exists university_document_types_univ_level_doc_unique;
alter table public.university_document_types
  add constraint university_document_types_univ_level_doc_unique
  unique nulls not distinct (university_id, level_id, document_type_id);

create index if not exists idx_university_doc_types_univ on public.university_document_types (university_id);
create index if not exists idx_university_doc_types_level on public.university_document_types (level_id);
create index if not exists idx_university_doc_types_verified_by on public.university_document_types (verified_by);

-- Ensure InitPlan-wrapped RLS + explicit grants
drop policy if exists university_document_types_select_staff on public.university_document_types;
drop policy if exists university_document_types_insert_admin on public.university_document_types;
drop policy if exists university_document_types_update_admin on public.university_document_types;
drop policy if exists university_document_types_delete_admin on public.university_document_types;

create policy university_document_types_select_staff
  on public.university_document_types for select
  to authenticated
  using ((select public.is_active_staff()));

create policy university_document_types_insert_admin
  on public.university_document_types for insert
  to authenticated
  with check ((select public.is_admin()));

create policy university_document_types_update_admin
  on public.university_document_types for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy university_document_types_delete_admin
  on public.university_document_types for delete
  to authenticated
  using ((select public.is_admin()));

grant select, insert, update, delete on table public.university_document_types to authenticated, service_role;
revoke all on table public.university_document_types from anon;

-- Admin RPC: atomically save structured university required documents for one level
create or replace function public.save_university_level_documents(
  p_university_id uuid,
  p_level_id uuid,
  p_items jsonb,
  p_mark_verified boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not (select public.is_admin()) then
    raise exception 'Forbidden';
  end if;
  if not exists (select 1 from public.universities where id = p_university_id) then
    raise exception 'University not found';
  end if;
  if p_level_id is not null and not exists (select 1 from public.levels where id = p_level_id) then
    raise exception 'Level not found';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'p_items must be a JSON array';
  end if;

  delete from public.university_document_types
  where university_id = p_university_id
    and level_id is not distinct from p_level_id;

  insert into public.university_document_types (
    university_id, level_id, document_type_id, needs_translation, note, sort_order, verified_by, verified_at
  )
  select
    p_university_id,
    p_level_id,
    (item ->> 'document_type_id')::uuid,
    coalesce((item ->> 'needs_translation')::boolean, false),
    nullif(btrim(coalesce(item ->> 'note', '')), ''),
    coalesce((item ->> 'sort_order')::integer, 0),
    case when coalesce(p_mark_verified, false) then v_uid else null end,
    case when coalesce(p_mark_verified, false) then now() else null end
  from jsonb_array_elements(p_items) as item;

  insert into public.activity_log (actor_id, action, entity, entity_id, details)
  values (
    v_uid,
    'university_updated',
    'university_document_types',
    p_university_id,
    jsonb_build_object(
      'level_id', p_level_id,
      'items_count', jsonb_array_length(p_items),
      'verified', coalesce(p_mark_verified, false)
    )
  );

  return jsonb_build_object('ok', true, 'count', jsonb_array_length(p_items));
end;
$$;

revoke all on function public.save_university_level_documents(uuid, uuid, jsonb, boolean) from public, anon;
grant execute on function public.save_university_level_documents(uuid, uuid, jsonb, boolean) to authenticated, service_role;
