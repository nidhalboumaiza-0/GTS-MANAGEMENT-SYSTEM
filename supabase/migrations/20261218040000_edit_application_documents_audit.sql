-- RPC to update application_documents atomically and log before/after in activity_log

create or replace function public.save_application_documents(
  p_application_id uuid,
  p_document_type_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_id uuid;
  v_univ_id uuid;
  v_applied_on date;
  v_student_name text;
  v_univ_name text;
  v_before_ids uuid[];
  v_after_ids uuid[];
  v_before_codes text[];
  v_after_codes text[];
begin
  select a.student_id, a.university_id, a.applied_on
  into v_student_id, v_univ_id, v_applied_on
  from public.applications a
  where a.id = p_application_id;

  if v_student_id is null then
    raise exception 'Application not found';
  end if;

  if not public.can_edit_student(v_student_id) then
    raise exception 'Forbidden';
  end if;

  select coalesce(array_agg(ad.document_type_id order by dt.sort_order, dt.code), '{}'::uuid[]),
         coalesce(array_agg(dt.code order by dt.sort_order, dt.code), '{}'::text[])
  into v_before_ids, v_before_codes
  from public.application_documents ad
  join public.document_types dt on dt.id = ad.document_type_id
  where ad.application_id = p_application_id;

  select coalesce(array_agg(dt.id order by dt.sort_order, dt.code), '{}'::uuid[]),
         coalesce(array_agg(dt.code order by dt.sort_order, dt.code), '{}'::text[])
  into v_after_ids, v_after_codes
  from public.document_types dt
  where dt.id = any(coalesce(p_document_type_ids, '{}'::uuid[]))
    and dt.is_active = true;

  if v_before_ids = v_after_ids then
    return;
  end if;

  delete from public.application_documents
  where application_id = p_application_id
    and not (document_type_id = any(v_after_ids));

  insert into public.application_documents (application_id, document_type_id, sent_on)
  select p_application_id, doc_id, v_applied_on
  from unnest(v_after_ids) as doc_id
  on conflict (application_id, document_type_id) do nothing;

  select btrim(s.first_name || ' ' || s.last_name) into v_student_name from public.students s where s.id = v_student_id;
  select u.name into v_univ_name from public.universities u where u.id = v_univ_id;

  insert into public.activity_log (actor_id, action, entity, entity_id, student_id, changes, details)
  values (
    (select auth.uid()),
    'application_documents_updated',
    'applications',
    p_application_id,
    v_student_id,
    jsonb_build_object(
      'documents_sent',
      jsonb_build_object('before', to_jsonb(v_before_codes), 'after', to_jsonb(v_after_codes))
    ),
    jsonb_build_object(
      'student_name', v_student_name,
      'university_id', v_univ_id,
      'university_name', v_univ_name
    )
  );
end;
$$;

revoke all on function public.save_application_documents(uuid, uuid[]) from public;
grant execute on function public.save_application_documents(uuid, uuid[]) to authenticated;
