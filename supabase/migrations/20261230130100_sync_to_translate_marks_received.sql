-- When a sibling doc receives a 'to_translate' sync signal and has the original file,
-- mark it at least 'received' even if that specific file does not require a translation.

create or replace function public._align_sibling_doc_status(
  p_target_doc_id uuid,
  p_source_status public.document_status,
  p_rejection_reason text,
  p_rejection_visible boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.student_documents%rowtype;
  v_has_orig boolean;
  v_has_trans boolean;
begin
  select * into v_t from public.student_documents where id = p_target_doc_id for update;
  if not found or v_t.excluded_at is not null then return; end if;

  select
    exists (select 1 from public.document_files where student_document_id = v_t.id and kind = 'original'),
    exists (select 1 from public.document_files where student_document_id = v_t.id and kind = 'translation')
  into v_has_orig, v_has_trans;

  if p_source_status = 'rejected' then
    if v_t.status in ('received', 'translated', 'validated') then
      update public.student_documents
      set status = 'rejected',
          rejection_reason = coalesce(nullif(btrim(p_rejection_reason), ''), 'Document à corriger'),
          rejection_visible_to_student = coalesce(p_rejection_visible, false)
      where id = v_t.id;
    elsif v_t.status = 'missing' and v_has_orig then
      update public.student_documents set status = 'received' where id = v_t.id;
      update public.student_documents
      set status = 'rejected',
          rejection_reason = coalesce(nullif(btrim(p_rejection_reason), ''), 'Document à corriger'),
          rejection_visible_to_student = coalesce(p_rejection_visible, false)
      where id = v_t.id;
    elsif v_t.status = 'to_translate' and v_has_orig then
      update public.student_documents
      set status = 'rejected',
          rejection_reason = coalesce(nullif(btrim(p_rejection_reason), ''), 'Document à corriger'),
          rejection_visible_to_student = coalesce(p_rejection_visible, false)
      where id = v_t.id;
    elsif v_t.status = 'rejected' and (
      v_t.rejection_reason is distinct from p_rejection_reason
      or v_t.rejection_visible_to_student is distinct from p_rejection_visible
    ) then
      update public.student_documents
      set rejection_reason = coalesce(nullif(btrim(p_rejection_reason), ''), 'Document à corriger'),
          rejection_visible_to_student = coalesce(p_rejection_visible, false)
      where id = v_t.id;
    end if;
    return;
  end if;

  if p_source_status = 'received' and v_t.status in ('missing', 'rejected') and v_has_orig then
    update public.student_documents
    set status = 'received', rejection_reason = null, rejection_visible_to_student = false
    where id = v_t.id;
    return;
  end if;

  if p_source_status = 'to_translate' and v_has_orig then
    if v_t.status in ('missing', 'rejected') then
      update public.student_documents
      set status = 'received', rejection_reason = null, rejection_visible_to_student = false
      where id = v_t.id;
      v_t.status := 'received';
    end if;
    if v_t.needs_translation and v_t.status = 'received' then
      update public.student_documents set status = 'to_translate' where id = v_t.id;
    end if;
    return;
  end if;

  if p_source_status = 'translated' and v_has_orig and v_has_trans then
    if v_t.status in ('missing', 'rejected') then
      update public.student_documents
      set status = 'received', rejection_reason = null, rejection_visible_to_student = false
      where id = v_t.id;
      v_t.status := 'received';
    end if;
    if v_t.status = 'received' and v_t.needs_translation then
      update public.student_documents set status = 'to_translate' where id = v_t.id;
      v_t.status := 'to_translate';
    end if;
    if v_t.status = 'to_translate' then
      update public.student_documents set status = 'translated' where id = v_t.id;
    end if;
    return;
  end if;

  if p_source_status = 'validated' and v_has_orig and v_t.status <> 'validated' then
    if v_t.status in ('missing', 'rejected') then
      update public.student_documents
      set status = 'received', rejection_reason = null, rejection_visible_to_student = false
      where id = v_t.id;
      v_t.status := 'received';
    end if;
    if v_t.needs_translation then
      if v_has_trans then
        if v_t.status = 'received' then
          update public.student_documents set status = 'to_translate' where id = v_t.id;
          v_t.status := 'to_translate';
        end if;
        if v_t.status = 'to_translate' then
          update public.student_documents set status = 'translated' where id = v_t.id;
          v_t.status := 'translated';
        end if;
        if v_t.status = 'translated' then
          update public.student_documents set status = 'validated' where id = v_t.id;
        end if;
      elsif v_t.status = 'received' then
        update public.student_documents set status = 'to_translate' where id = v_t.id;
      end if;
    else
      if v_t.status in ('received', 'translated') then
        update public.student_documents set status = 'validated' where id = v_t.id;
      end if;
    end if;
  end if;
end;
$$;

revoke all on function public._align_sibling_doc_status(uuid, public.document_status, text, boolean) from public, anon, authenticated;
grant execute on function public._align_sibling_doc_status(uuid, public.document_status, text, boolean) to service_role;

-- Backfill any remaining missing siblings whose source is to_translate
do $$
declare
  v_src record;
  v_sib_id uuid;
begin
  perform set_config('app.syncing_related_docs', 'on', true);
  perform set_config('app.skip_milestone_notifications', 'on', true);
  for v_src in
    select sd.id, sd.student_id, sd.document_type_id, coalesce(sd.year_label, '') as yr,
           sd.status, sd.rejection_reason, sd.rejection_visible_to_student
    from public.student_documents sd
    where sd.excluded_at is null
      and sd.status = 'to_translate'
      and exists (select 1 from public.document_files df where df.student_document_id = sd.id and df.kind = 'original')
  loop
    for v_sib_id in
      select sd.id
      from public.student_documents sd
      where sd.student_id = v_src.student_id
        and sd.document_type_id = v_src.document_type_id
        and coalesce(sd.year_label, '') = v_src.yr
        and sd.id <> v_src.id
        and sd.excluded_at is null
        and sd.status = 'missing'
    loop
      perform public._copy_missing_file_links(v_src.id, v_sib_id);
      perform public._align_sibling_doc_status(v_sib_id, v_src.status, v_src.rejection_reason, v_src.rejection_visible_to_student);
    end loop;
  end loop;
  perform set_config('app.skip_milestone_notifications', 'off', true);
  perform set_config('app.syncing_related_docs', 'off', true);
end;
$$;
