-- Read-only SELECT policies for Super Admin platform analytics.
-- Zero write policies are added. Emails, student_credentials, and Storage object
-- downloads remain strictly inaccessible to super admins.

drop policy if exists countries_select_super_admin on public.countries;
create policy countries_select_super_admin
  on public.countries for select
  to authenticated
  using ((select public.is_super_admin()));

drop policy if exists levels_select_super_admin on public.levels;
create policy levels_select_super_admin
  on public.levels for select
  to authenticated
  using ((select public.is_super_admin()));

drop policy if exists student_documents_select_super_admin on public.student_documents;
create policy student_documents_select_super_admin
  on public.student_documents for select
  to authenticated
  using ((select public.is_super_admin()));

drop policy if exists document_files_select_super_admin on public.document_files;
create policy document_files_select_super_admin
  on public.document_files for select
  to authenticated
  using ((select public.is_super_admin()));

drop policy if exists student_accounts_select_super_admin on public.student_accounts;
create policy student_accounts_select_super_admin
  on public.student_accounts for select
  to authenticated
  using ((select public.is_super_admin()));

drop policy if exists ai_usage_select_super_admin on public.ai_usage;
create policy ai_usage_select_super_admin
  on public.ai_usage for select
  to authenticated
  using ((select public.is_super_admin()));

drop policy if exists scholarships_select_super_admin on public.scholarships;
create policy scholarships_select_super_admin
  on public.scholarships for select
  to authenticated
  using ((select public.is_super_admin()));

drop policy if exists visa_requirements_select_super_admin on public.visa_requirements;
create policy visa_requirements_select_super_admin
  on public.visa_requirements for select
  to authenticated
  using ((select public.is_super_admin()));
