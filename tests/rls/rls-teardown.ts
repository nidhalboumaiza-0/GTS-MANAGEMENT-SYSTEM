import type { RlsTestContext } from "./rls-test-helpers";

export async function teardownRlsContext(ctx: RlsTestContext | undefined) {
  if (!ctx) return;
  const sb = ctx.adminService;
  const errors: string[] = [];
  const check = (label: string, err: { message: string } | null | undefined) => {
    if (err) errors.push(`${label}: ${err.message}`);
  };

  if (ctx.tempRequirementId) ctx.createdRequirementIds.push(ctx.tempRequirementId);
  if (ctx.tempDocTypeId) ctx.createdDocTypeIds.push(ctx.tempDocTypeId);

  if (ctx.createdStoragePaths.length > 0) {
    check("storage.remove", (await sb.storage.from("student-files").remove(ctx.createdStoragePaths)).error);
  }
  if (ctx.createdEmailIds.length > 0) {
    check("email_ai_changes", (await sb.from("email_ai_changes").delete().in("email_id", ctx.createdEmailIds)).error);
    check("email_ai_corrections", (await sb.from("email_ai_corrections").delete().in("email_id", ctx.createdEmailIds)).error);
    check("emails", (await sb.from("emails").delete().in("id", ctx.createdEmailIds)).error);
  }
  if (ctx.createdStudentIds.length > 0) {
    check("students(tracked)", (await sb.from("students").delete().in("id", ctx.createdStudentIds)).error);
  }
  if (ctx.createdCountryIds.length > 0) {
    check("students(byCountry)", (await sb.from("students").delete().in("country_id", ctx.createdCountryIds)).error);
  }
  if (ctx.createdLevelIds.length > 0) {
    check("students(byLevel)", (await sb.from("students").delete().in("level_id", ctx.createdLevelIds)).error);
  }
  await teardownCatalogEntities(ctx, check);
  for (const userId of ctx.createdUserIds) {
    check(`ai_usage(${userId})`, (await sb.from("ai_usage").delete().eq("user_id", userId)).error);
    check(`profiles(${userId})`, (await sb.from("profiles").delete().eq("id", userId)).error);
    check(`auth.deleteUser(${userId})`, (await sb.auth.admin.deleteUser(userId)).error);
  }
  if (errors.length > 0) {
    throw new Error(`teardownRlsContext(${ctx.tag}) failed:\n  - ${errors.join("\n  - ")}`);
  }
}

async function teardownCatalogEntities(
  ctx: RlsTestContext,
  check: (label: string, err: { message: string } | null | undefined) => void,
) {
  const sb = ctx.adminService;
  if (ctx.createdUniversityIds.length > 0) {
    const uids = [...new Set(ctx.createdUniversityIds)];
    const { data: progs } = await sb.from("university_programs").select("id").in("university_id", uids);
    const pids = (progs ?? []).map((p) => p.id);
    if (pids.length > 0) {
      check("catalog_suggestions(prog)", (await sb.from("catalog_suggestions").delete().eq("entity_type", "program").in("entity_id", pids)).error);
    }
    check("catalog_suggestions(uni)", (await sb.from("catalog_suggestions").delete().eq("entity_type", "university").in("entity_id", uids)).error);
    check("applications(byUni)", (await sb.from("applications").delete().in("university_id", uids)).error);
    check("university_contacts", (await sb.from("university_contacts").delete().in("university_id", uids)).error);
    check("university_reports", (await sb.from("university_reports").delete().in("university_id", uids)).error);
    check("university_favourites", (await sb.from("university_favourites").delete().in("university_id", uids)).error);
    check("university_translations", (await sb.from("university_translations").delete().in("university_id", uids)).error);
    check("university_programs", (await sb.from("university_programs").delete().in("university_id", uids)).error);
    check("university_levels", (await sb.from("university_levels").delete().in("university_id", uids)).error);
    check("university_study_fields", (await sb.from("university_study_fields").delete().in("university_id", uids)).error);
    check("university_document_types", (await sb.from("university_document_types").delete().in("university_id", uids)).error);
    check("universities", (await sb.from("universities").delete().in("id", uids)).error);
  }
  if (ctx.createdScholarshipIds.length > 0) {
    const sids = [...new Set(ctx.createdScholarshipIds)];
    check("scholarship_requirements", (await sb.from("scholarship_requirements").delete().in("scholarship_id", sids)).error);
    check("scholarships", (await sb.from("scholarships").delete().in("id", sids)).error);
  }
  if (ctx.createdVisaTypeIds.length > 0) {
    const vids = [...new Set(ctx.createdVisaTypeIds)];
    check("visa_requirements", (await sb.from("visa_requirements").delete().in("visa_type_id", vids)).error);
    check("visa_types", (await sb.from("visa_types").delete().in("id", vids)).error);
  }
  if (ctx.createdRequirementIds.length > 0) {
    check("requirements(tracked)", (await sb.from("requirements").delete().in("id", [...new Set(ctx.createdRequirementIds)])).error);
  }
  if (ctx.createdCountryIds.length > 0) {
    check("requirements(byCountry)", (await sb.from("requirements").delete().in("country_id", ctx.createdCountryIds)).error);
  }
  if (ctx.createdLevelIds.length > 0) {
    check("requirements(byLevel)", (await sb.from("requirements").delete().in("level_id", ctx.createdLevelIds)).error);
  }
  if (ctx.createdDocTypeIds.length > 0) {
    const dtIds = [...new Set(ctx.createdDocTypeIds)];
    check("requirements(byDocType)", (await sb.from("requirements").delete().in("document_type_id", dtIds)).error);
    check("student_documents(byDocType)", (await sb.from("student_documents").delete().in("document_type_id", dtIds)).error);
    check("document_types", (await sb.from("document_types").delete().in("id", dtIds)).error);
  }
  if (ctx.createdStudyFieldIds.length > 0) {
    check("study_fields", (await sb.from("study_fields").delete().in("id", [...new Set(ctx.createdStudyFieldIds)])).error);
  }
  if (ctx.createdLevelIds.length > 0) {
    check("levels", (await sb.from("levels").delete().in("id", [...new Set(ctx.createdLevelIds)])).error);
  }
  if (ctx.createdCountryIds.length > 0) {
    check("countries", (await sb.from("countries").delete().in("id", [...new Set(ctx.createdCountryIds)])).error);
  }
}
