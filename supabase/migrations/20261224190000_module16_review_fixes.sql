-- Part A (Module 16 review fixes):
-- A1: service_role match_students_by_name (Latin/Arabic, any token order)
-- A3: service_role match_students_by_reference (linked emails' extracted.referenceNumber)
-- A4: normalized passport expression index + service_role match_students_by_passport
-- A5: student_notes strict RLS trigger (no client edited_by_human=false), atomic merge/mutate RPCs, last_email_activity_at
-- A6: SQL-aggregated get_university_agency_stats & search_catalog_for_assistant (security invoker)

-- A4: Immutable passport/reference normalizer & expression index
create or replace function public.normalize_passport_token(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select upper(regexp_replace(coalesce(input, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create index if not exists idx_students_passport_norm
  on public.students (public.normalize_passport_token(passport_number))
  where passport_number is not null;

create index if not exists idx_emails_extracted_ref_norm
  on public.emails (public.normalize_passport_token(extracted->>'referenceNumber'))
  where student_id is not null
    and is_restricted = false
    and extracted->>'referenceNumber' is not null;

-- A4: Service-role normalized passport lookup
create or replace function public.match_students_by_passport(
  p_tokens text[],
  p_limit integer default 20
)
returns table (
  id uuid,
  first_name text,
  last_name text,
  name_ar text,
  passport_number text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_norm text[];
begin
  select array_agg(distinct public.normalize_passport_token(t))
    into v_norm
    from unnest(coalesce(p_tokens, '{}')) as t
   where length(public.normalize_passport_token(t)) >= 5;

  if v_norm is null or array_length(v_norm, 1) is null then
    return;
  end if;

  return query
  select s.id, s.first_name, s.last_name, s.name_ar, s.passport_number
    from public.students s
   where s.passport_number is not null
     and public.normalize_passport_token(s.passport_number) = any(v_norm)
   limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

revoke all on function public.match_students_by_passport(text[], integer) from public, anon, authenticated;
grant execute on function public.match_students_by_passport(text[], integer) to service_role;

-- A1: Service-role normalized name search (Latin & Arabic, first/last in any order)
create or replace function public.match_students_by_name(
  p_name text,
  p_limit integer default 20
)
returns table (
  id uuid,
  first_name text,
  last_name text,
  name_ar text,
  passport_number text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_norm text := public.normalize_search_text(p_name);
  v_tokens text[];
begin
  if length(coalesce(v_norm, '')) < 3 then
    return;
  end if;

  v_tokens := array(
    select t from unnest(string_to_array(v_norm, ' ')) as t
     where length(t) >= 2
  );

  return query
  select s.id, s.first_name, s.last_name, s.name_ar, s.passport_number
    from public.students s
   where (
     s.search_text like '%' || v_norm || '%'
     or (
       array_length(v_tokens, 1) is not null
       and not exists (
         select 1 from unnest(v_tokens) as tok
          where s.search_text not like '%' || tok || '%'
       )
     )
     or extensions.similarity(public.normalize_search_text(concat_ws(' ', s.first_name, s.last_name)), v_norm) >= 0.45
     or (
       s.name_ar is not null
       and extensions.similarity(public.normalize_search_text(s.name_ar), v_norm) >= 0.45
     )
   )
   order by greatest(
     extensions.similarity(public.normalize_search_text(concat_ws(' ', s.first_name, s.last_name)), v_norm),
     case when s.name_ar is not null then extensions.similarity(public.normalize_search_text(s.name_ar), v_norm) else 0 end
   ) desc
   limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

revoke all on function public.match_students_by_name(text, integer) from public, anon, authenticated;
grant execute on function public.match_students_by_name(text, integer) to service_role;

-- A3: Service-role reference lookup against linked non-restricted emails' extracted.referenceNumber
create or replace function public.match_students_by_reference(
  p_tokens text[],
  p_limit integer default 20
)
returns table (
  student_id uuid,
  application_id uuid,
  matched_ref text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_norm text[];
begin
  select array_agg(distinct public.normalize_passport_token(t))
    into v_norm
    from unnest(coalesce(p_tokens, '{}')) as t
   where length(public.normalize_passport_token(t)) >= 6
     and public.normalize_passport_token(t) ~ '[0-9]';

  if v_norm is null or array_length(v_norm, 1) is null then
    return;
  end if;

  return query
  select distinct on (e.student_id)
    e.student_id,
    e.application_id,
    public.normalize_passport_token(e.extracted->>'referenceNumber') as matched_ref
    from public.emails e
   where e.student_id is not null
     and e.is_restricted = false
     and e.extracted->>'referenceNumber' is not null
     and length(public.normalize_passport_token(e.extracted->>'referenceNumber')) >= 6
     and public.normalize_passport_token(e.extracted->>'referenceNumber') = any(v_norm)
   order by e.student_id, e.received_at desc
   limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

revoke all on function public.match_students_by_reference(text[], integer) from public, anon, authenticated;
grant execute on function public.match_students_by_reference(text[], integer) to service_role;

-- A5: Add last_email_activity_at for late-linked emails & retry reset
alter table public.student_notes
  add column if not exists last_email_activity_at timestamptz;

-- A5: Enforce strict client rule: authenticated users cannot insert OR modify items with edited_by_human=false
create or replace function public.guard_student_notes_human_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_old_item jsonb;
  v_new_item jsonb;
  v_item_id text;
begin
  if current_user = 'authenticated' then
    if jsonb_typeof(new.items) <> 'array' then
      raise exception 'items must be a JSON array';
    end if;

    if tg_op = 'INSERT' then
      for v_new_item in select value from jsonb_array_elements(new.items) loop
        if not coalesce((v_new_item->>'edited_by_human')::boolean, false) then
          raise exception 'Clients cannot insert AI note items';
        end if;
      end loop;
    elsif tg_op = 'UPDATE' then
      -- Existing human items cannot have edited_by_human cleared
      for v_old_item in select value from jsonb_array_elements(coalesce(old.items, '[]'::jsonb)) loop
        if coalesce((v_old_item->>'edited_by_human')::boolean, false) then
          select value into v_new_item
            from jsonb_array_elements(new.items)
           where value->>'id' = v_old_item->>'id'
           limit 1;
          if v_new_item is not null and not coalesce((v_new_item->>'edited_by_human')::boolean, false) then
            raise exception 'Cannot clear edited_by_human on a human-edited note item';
          end if;
        end if;
      end loop;

      -- Clients cannot insert a new AI item or modify an existing AI item while keeping edited_by_human=false
      for v_new_item in select value from jsonb_array_elements(new.items) loop
        if not coalesce((v_new_item->>'edited_by_human')::boolean, false) then
          v_item_id := v_new_item->>'id';
          select value into v_old_item
            from jsonb_array_elements(coalesce(old.items, '[]'::jsonb))
           where value->>'id' = v_item_id
           limit 1;
          if v_old_item is null or v_old_item is distinct from v_new_item then
            raise exception 'Clients cannot insert or modify AI note items';
          end if;
        end if;
      end loop;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_student_notes_human_flag on public.student_notes;
create trigger trg_guard_student_notes_human_flag
  before insert or update on public.student_notes
  for each row execute function public.guard_student_notes_human_flag();

-- A5: Atomic AI merge under row lock (always preserves CURRENT human-edited items!)
create or replace function public.save_student_notes_ai_merge(
  p_student_id uuid,
  p_ai_items jsonb,
  p_last_email_received_at timestamptz,
  p_last_email_activity_at timestamptz
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing jsonb;
  v_human jsonb;
  v_ai jsonb := coalesce(p_ai_items, '[]'::jsonb);
  v_merged jsonb;
begin
  insert into public.student_notes (student_id, items)
  values (p_student_id, '[]'::jsonb)
  on conflict (student_id) do nothing;

  select items into v_existing
    from public.student_notes
   where student_id = p_student_id
   for update;

  select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_human
    from jsonb_array_elements(coalesce(v_existing, '[]'::jsonb)) as elem
   where coalesce((elem->>'edited_by_human')::boolean, false);

  select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_merged
    from (
      select elem from jsonb_array_elements(v_human) as elem
      union all
      select elem from jsonb_array_elements(v_ai) as elem
      limit 40
    ) s;

  update public.student_notes
     set items = v_merged,
         last_built_at = now(),
         last_email_received_at = p_last_email_received_at,
         last_email_activity_at = p_last_email_activity_at,
         build_attempts = 0,
         last_error = null,
         updated_at = now()
   where student_id = p_student_id;

  return jsonb_array_length(v_merged);
end;
$$;

revoke all on function public.save_student_notes_ai_merge(uuid, jsonb, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.save_student_notes_ai_merge(uuid, jsonb, timestamptz, timestamptz) to service_role;

-- A5: Atomic UI note mutation under row lock (add / edit / delete)
create or replace function public.mutate_student_note_item(
  p_student_id uuid,
  p_op text,
  p_item_id text,
  p_kind text default null,
  p_text text default null,
  p_due_date date default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_existing jsonb;
  v_next jsonb;
  v_new_id text := coalesce(nullif(p_item_id, ''), gen_random_uuid()::text);
  v_new_item jsonb;
begin
  if v_uid is null or not public.is_active_staff() or not public.can_edit_student(p_student_id) then
    raise exception 'Forbidden';
  end if;

  insert into public.student_notes (student_id, items)
  values (p_student_id, '[]'::jsonb)
  on conflict (student_id) do nothing;

  select items into v_existing
    from public.student_notes
   where student_id = p_student_id
   for update;

  if p_op = 'delete' then
    select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_next
      from jsonb_array_elements(coalesce(v_existing, '[]'::jsonb)) as elem
     where elem->>'id' is distinct from p_item_id;
  elsif p_op = 'upsert' then
    v_new_item := jsonb_build_object(
      'id', v_new_id,
      'kind', p_kind,
      'text', p_text,
      'due_date', case when p_due_date is null then null else to_char(p_due_date, 'YYYY-MM-DD') end,
      'source_email_ids', coalesce(
        (select elem->'source_email_ids' from jsonb_array_elements(coalesce(v_existing, '[]'::jsonb)) elem where elem->>'id' = p_item_id limit 1),
        '[]'::jsonb
      ),
      'edited_by_human', true,
      'edited_by', v_uid::text,
      'updated_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    );
    if exists (select 1 from jsonb_array_elements(coalesce(v_existing, '[]'::jsonb)) elem where elem->>'id' = p_item_id) then
      select coalesce(jsonb_agg(case when elem->>'id' = p_item_id then v_new_item else elem end), '[]'::jsonb)
        into v_next
        from jsonb_array_elements(coalesce(v_existing, '[]'::jsonb)) elem;
    else
      v_next := jsonb_build_array(v_new_item) || coalesce(v_existing, '[]'::jsonb);
    end if;
  else
    raise exception 'Invalid op';
  end if;

  update public.student_notes
     set items = v_next,
         updated_at = now()
   where student_id = p_student_id;

  return jsonb_build_object('ok', true, 'id', v_new_id);
end;
$$;

revoke all on function public.mutate_student_note_item(uuid, text, text, text, text, date) from public, anon;
grant execute on function public.mutate_student_note_item(uuid, text, text, text, text, date) to authenticated;

-- A6: SQL-aggregated university agency stats (caller RLS)
create or replace function public.get_university_agency_stats(p_university_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'preparing', count(*) filter (where a.status = 'preparing'),
    'submitted', count(*) filter (where a.status = 'submitted'),
    'accepted', count(*) filter (where a.status = 'accepted'),
    'refused', count(*) filter (where a.status = 'refused'),
    'withdrawn', count(*) filter (where a.status = 'withdrawn')
  )
  from public.applications a
  where a.university_id = p_university_id;
$$;

revoke all on function public.get_university_agency_stats(uuid) from public, anon;
grant execute on function public.get_university_agency_stats(uuid) to authenticated;

-- A6: Enhanced search_catalog RPC with field, level, doctorate, language, program filters + SQL stats
create or replace function public.search_catalog_for_assistant(
  p_country_code text default null,
  p_field_code text default null,
  p_level_code text default null,
  p_offers_doctorate boolean default null,
  p_teaching_language text default null,
  p_program_query text default null,
  p_query text default null,
  p_limit integer default 12
)
returns table (
  id uuid,
  name text,
  city text,
  country_code text,
  country_name_fr text,
  application_url text,
  how_to_apply text,
  required_documents jsonb,
  language_requirement text,
  teaching_languages text[],
  offers_doctorate boolean,
  default_fee_amount integer,
  fee_currency text,
  is_free boolean,
  matching_programs jsonb,
  agency_total bigint,
  agency_accepted bigint,
  agency_refused bigint,
  agency_pending bigint,
  agency_withdrawn bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    u.id,
    u.name,
    u.city,
    c.code as country_code,
    c.name_fr as country_name_fr,
    u.application_url,
    u.how_to_apply,
    u.required_documents,
    u.language_requirement,
    u.teaching_languages,
    u.offers_doctorate,
    u.default_fee_amount,
    u.fee_currency,
    u.is_free,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'teachingLanguage', p.teaching_language, 'isFree', p.is_free, 'feeAmount', p.fee_amount, 'feeCurrency', p.fee_currency))
        from (
          select up.id, up.name, up.teaching_language, up.is_free, up.fee_amount, up.fee_currency
            from public.university_programs up
           where up.university_id = u.id
             and up.is_active = true
             and (p_program_query is null or up.name ilike '%' || btrim(p_program_query) || '%')
           order by up.name
           limit 5
        ) p
    ), '[]'::jsonb) as matching_programs,
    (select count(*) from public.applications a where a.university_id = u.id) as agency_total,
    (select count(*) from public.applications a where a.university_id = u.id and a.status = 'accepted') as agency_accepted,
    (select count(*) from public.applications a where a.university_id = u.id and a.status = 'refused') as agency_refused,
    (select count(*) from public.applications a where a.university_id = u.id and a.status in ('preparing', 'submitted')) as agency_pending,
    (select count(*) from public.applications a where a.university_id = u.id and a.status = 'withdrawn') as agency_withdrawn
  from public.universities u
  join public.countries c on c.id = u.country_id
  where u.is_active = true
    and (p_country_code is null or c.code = lower(btrim(p_country_code)))
    and (p_offers_doctorate is null or u.offers_doctorate = p_offers_doctorate)
    and (p_teaching_language is null or exists (
      select 1 from unnest(coalesce(u.teaching_languages, '{}')) tl
       where lower(tl) like '%' || lower(btrim(p_teaching_language)) || '%'
    ))
    and (p_query is null or u.name ilike '%' || btrim(p_query) || '%' or u.search_text like '%' || public.normalize_search_text(p_query) || '%')
    and (p_field_code is null or exists (
      select 1 from public.university_study_fields usf
      join public.study_fields sf on sf.id = usf.study_field_id
       where usf.university_id = u.id and sf.code = lower(btrim(p_field_code))
    ))
    and (p_level_code is null or exists (
      select 1 from public.university_levels ul
      join public.levels lv on lv.id = ul.level_id
       where ul.university_id = u.id and lv.code = lower(btrim(p_level_code))
    ))
    and (p_program_query is null or exists (
      select 1 from public.university_programs up
       where up.university_id = u.id and up.is_active = true and up.name ilike '%' || btrim(p_program_query) || '%'
    ))
  order by u.name
  limit greatest(1, least(coalesce(p_limit, 12), 20));
$$;

revoke all on function public.search_catalog_for_assistant(text, text, text, boolean, text, text, text, integer) from public, anon;
grant execute on function public.search_catalog_for_assistant(text, text, text, boolean, text, text, text, integer) to authenticated;
