-- QA Fixes (2026-12-20):
-- 1. QA-004: Add leading indexes for the 16 unindexed foreign keys.
-- 2. QA-002: Cascade-delete pending/conflict catalog_suggestions when parent catalog rows are deleted,
--            and delete existing orphan catalog_suggestions rows.
-- 3. QA-003: Wrap is_active_staff(), is_admin(), and auth.uid() in (select ...) across all public RLS policies
--            so Postgres evaluates them once per query (InitPlan) instead of per row.

-- 1. Missing FK indexes
create index if not exists idx_document_files_reused_from_file_id
  on public.document_files (reused_from_file_id);
create index if not exists idx_emails_application_id
  on public.emails (application_id);
create index if not exists idx_sync_runs_triggered_by
  on public.sync_runs (triggered_by);
create index if not exists idx_student_tasks_application_id
  on public.student_tasks (application_id);
create index if not exists idx_student_tasks_source_email_id
  on public.student_tasks (source_email_id);
create index if not exists idx_student_tasks_created_by
  on public.student_tasks (created_by);
create index if not exists idx_student_tasks_done_by
  on public.student_tasks (done_by);
create index if not exists idx_email_ai_changes_applied_by_user_id
  on public.email_ai_changes (applied_by_user_id);
create index if not exists idx_email_ai_changes_undone_by
  on public.email_ai_changes (undone_by);
create index if not exists idx_notifications_student_id
  on public.notifications (student_id);
create index if not exists idx_notifications_email_id
  on public.notifications (email_id);
create index if not exists idx_notifications_task_id
  on public.notifications (task_id);
create index if not exists idx_university_contacts_scholarship_id
  on public.university_contacts (scholarship_id);
create index if not exists idx_university_contacts_country_id
  on public.university_contacts (country_id);
create index if not exists idx_university_contacts_source_email_id
  on public.university_contacts (source_email_id);
create index if not exists idx_catalog_suggestions_decided_by
  on public.catalog_suggestions (decided_by);

-- 2. Delete existing orphan catalog_suggestions (from deleted test universities/programs/scholarships/visa_types)
delete from public.catalog_suggestions cs
where cs.entity_type = 'university'
  and not exists (select 1 from public.universities u where u.id = cs.entity_id);

delete from public.catalog_suggestions cs
where cs.entity_type = 'program'
  and not exists (select 1 from public.university_programs p where p.id = cs.entity_id);

delete from public.catalog_suggestions cs
where cs.entity_type = 'scholarship'
  and not exists (select 1 from public.scholarships s where s.id = cs.entity_id);

delete from public.catalog_suggestions cs
where cs.entity_type = 'visa_rule'
  and not exists (select 1 from public.visa_types v where v.id = cs.entity_id);

-- 3. Cascade triggers to delete pending/conflict catalog_suggestions when parent catalog items are deleted
create or replace function public.cleanup_catalog_suggestions_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.catalog_suggestions
  where entity_type = tg_argv[0]
    and entity_id = old.id
    and status in ('pending', 'conflict');
  return old;
end;
$$;

drop trigger if exists trg_universities_cleanup_suggestions on public.universities;
create trigger trg_universities_cleanup_suggestions
  after delete on public.universities
  for each row execute function public.cleanup_catalog_suggestions_on_delete('university');

drop trigger if exists trg_university_programs_cleanup_suggestions on public.university_programs;
create trigger trg_university_programs_cleanup_suggestions
  after delete on public.university_programs
  for each row execute function public.cleanup_catalog_suggestions_on_delete('program');

drop trigger if exists trg_scholarships_cleanup_suggestions on public.scholarships;
create trigger trg_scholarships_cleanup_suggestions
  after delete on public.scholarships
  for each row execute function public.cleanup_catalog_suggestions_on_delete('scholarship');

drop trigger if exists trg_visa_types_cleanup_suggestions on public.visa_types;
create trigger trg_visa_types_cleanup_suggestions
  after delete on public.visa_types
  for each row execute function public.cleanup_catalog_suggestions_on_delete('visa_rule');

-- 4. Wrap auth/helper calls in (select ...) across all public RLS policies (InitPlan optimization)
do $$
declare
  pol record;
  new_qual text;
  new_check text;
  roles_sql text;
  changed boolean;
  stmt text;
begin
  for pol in
    select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
    from pg_policies
    where schemaname = 'public'
  loop
    new_qual := pol.qual;
    new_check := pol.with_check;
    changed := false;

    if new_qual is not null then
      -- Replace unwrapped public.is_active_staff(), public.is_admin(), auth.uid()
      new_qual := regexp_replace(new_qual, '(?<!SELECT\s)(?<!select\s)\bpublic\.is_active_staff\(\)', '(select public.is_active_staff())', 'g');
      new_qual := regexp_replace(new_qual, '(?<!SELECT\s)(?<!select\s)(?<!public\.)\bis_active_staff\(\)', '(select public.is_active_staff())', 'g');
      new_qual := regexp_replace(new_qual, '(?<!SELECT\s)(?<!select\s)\bpublic\.is_admin\(\)', '(select public.is_admin())', 'g');
      new_qual := regexp_replace(new_qual, '(?<!SELECT\s)(?<!select\s)(?<!public\.)\bis_admin\(\)', '(select public.is_admin())', 'g');
      new_qual := regexp_replace(new_qual, '(?<!SELECT\s)(?<!select\s)\bauth\.uid\(\)', '(select auth.uid())', 'g');
      if new_qual is distinct from pol.qual then
        changed := true;
      end if;
    end if;

    if new_check is not null then
      new_check := regexp_replace(new_check, '(?<!SELECT\s)(?<!select\s)\bpublic\.is_active_staff\(\)', '(select public.is_active_staff())', 'g');
      new_check := regexp_replace(new_check, '(?<!SELECT\s)(?<!select\s)(?<!public\.)\bis_active_staff\(\)', '(select public.is_active_staff())', 'g');
      new_check := regexp_replace(new_check, '(?<!SELECT\s)(?<!select\s)\bpublic\.is_admin\(\)', '(select public.is_admin())', 'g');
      new_check := regexp_replace(new_check, '(?<!SELECT\s)(?<!select\s)(?<!public\.)\bis_admin\(\)', '(select public.is_admin())', 'g');
      new_check := regexp_replace(new_check, '(?<!SELECT\s)(?<!select\s)\bauth\.uid\(\)', '(select auth.uid())', 'g');
      if new_check is distinct from pol.with_check then
        changed := true;
      end if;
    end if;

    if changed then
      select string_agg(quote_ident(r), ', ') into roles_sql from unnest(pol.roles) as r;
      if roles_sql is null or roles_sql = '' then
        roles_sql := 'PUBLIC';
      end if;

      stmt := format('alter policy %I on %I.%I to %s', pol.policyname, pol.schemaname, pol.tablename, roles_sql);
      if new_qual is not null then
        stmt := stmt || format(' using (%s)', new_qual);
      end if;
      if new_check is not null then
        stmt := stmt || format(' with check (%s)', new_check);
      end if;
      execute stmt;
    end if;
  end loop;
end;
$$;
