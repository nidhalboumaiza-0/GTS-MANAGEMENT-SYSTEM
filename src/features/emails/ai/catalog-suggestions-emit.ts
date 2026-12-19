import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { MatchedCatalogUniversity } from "./catalog-university-match";
import { upsertCatalogSuggestion } from "./catalog-suggestions-upsert";
import type { CatalogExtractionOutput } from "./schemas";

async function suggestProgramFee(
  admin: SupabaseClient<Database>,
  univ: MatchedCatalogUniversity,
  emailId: string,
  cat: CatalogExtractionOutput,
  newFee: Json,
): Promise<boolean> {
  if (!cat.feeProgramName) return false;
  const { data: progs } = await admin
    .from("university_programs")
    .select("id, is_free, fee_amount, fee_currency")
    .eq("university_id", univ.id)
    .ilike("name", `%${cat.feeProgramName.trim()}%`)
    .limit(2);
  if (!progs || progs.length !== 1) return false;

  const p = progs[0];
  const hasOld = p.fee_amount !== null && p.fee_currency !== null;
  if (hasOld && p.fee_amount === cat.feeAmountMinor && p.fee_currency === cat.feeCurrency) return true;
  await upsertCatalogSuggestion(admin, {
    entityType: "program",
    entityId: p.id,
    field: "fee",
    oldValue: hasOld ? { amount: p.fee_amount, currency: p.fee_currency, is_free: p.is_free } : null,
    newValue: newFee,
    isConflict: hasOld,
    emailId,
  });
  return true;
}

async function suggestUniversityFee(
  admin: SupabaseClient<Database>,
  univ: MatchedCatalogUniversity,
  emailId: string,
  cat: CatalogExtractionOutput,
) {
  if (cat.feeIsStudentSpecific || cat.feeAmountMinor === null || !cat.feeCurrency) return;
  const newFee: Json = { amount: cat.feeAmountMinor, currency: cat.feeCurrency, is_free: cat.feeAmountMinor === 0 };
  if (await suggestProgramFee(admin, univ, emailId, cat, newFee)) return;

  const hasOld = univ.defaultFeeAmount !== null && univ.feeCurrency !== null;
  if (hasOld && univ.defaultFeeAmount === cat.feeAmountMinor && univ.feeCurrency === cat.feeCurrency) return;
  await upsertCatalogSuggestion(admin, {
    entityType: "university",
    entityId: univ.id,
    field: "default_fee",
    oldValue: hasOld ? { amount: univ.defaultFeeAmount, currency: univ.feeCurrency, is_free: univ.defaultFeeAmount === 0 } : null,
    newValue: newFee,
    isConflict: hasOld,
    emailId,
  });
}

export async function emitUniversitySuggestions(
  admin: SupabaseClient<Database>,
  univ: MatchedCatalogUniversity,
  emailId: string,
  cat: CatalogExtractionOutput,
) {
  await suggestUniversityFee(admin, univ, emailId, cat);

  if (cat.applicationUrl && cat.applicationUrl !== univ.applicationUrl) {
    await upsertCatalogSuggestion(admin, { entityType: "university", entityId: univ.id, field: "application_url", oldValue: univ.applicationUrl, newValue: cat.applicationUrl, isConflict: Boolean(univ.applicationUrl), emailId });
  }
  if (cat.languageLevel && cat.languageLevel !== univ.languageRequirement) {
    await upsertCatalogSuggestion(admin, { entityType: "university", entityId: univ.id, field: "language_requirement", oldValue: univ.languageRequirement, newValue: cat.languageLevel, isConflict: Boolean(univ.languageRequirement), emailId });
  }
  if (cat.requiredDocuments.length > 0) {
    await upsertCatalogSuggestion(admin, { entityType: "university", entityId: univ.id, field: "required_documents", oldValue: null, newValue: cat.requiredDocuments, isConflict: false, emailId });
  }
  for (const dl of cat.deadlines) {
    await upsertCatalogSuggestion(admin, { entityType: "university", entityId: univ.id, field: "deadline", oldValue: null, newValue: dl, isConflict: false, emailId });
  }
  for (const progName of cat.programs.slice(0, 3)) {
    const { data: existingProg } = await admin.from("university_programs").select("id").eq("university_id", univ.id).ilike("name", progName.trim()).limit(1);
    if (!existingProg || existingProg.length === 0) {
      await upsertCatalogSuggestion(admin, { entityType: "university", entityId: univ.id, field: "new_program", oldValue: null, newValue: { name: progName.trim() }, isConflict: false, emailId });
    }
  }
}

export async function emitVisaRuleSuggestions(
  admin: SupabaseClient<Database>,
  studentId: string,
  emailId: string,
  cat: CatalogExtractionOutput | null,
) {
  const visa = cat?.visaRules;
  if (!visa) return;
  const { data: stu } = await admin.from("students").select("country_id").eq("id", studentId).maybeSingle();
  if (!stu?.country_id) return;

  const { data: visaTypes } = await admin
    .from("visa_types")
    .select("id, visa_fee, financial_requirement")
    .eq("country_id", stu.country_id)
    .eq("is_active", true)
    .limit(1);
  const targetVisa = visaTypes?.[0];
  if (!targetVisa) return;

  if (visa.feeText && visa.feeText !== targetVisa.visa_fee) {
    await upsertCatalogSuggestion(admin, { entityType: "visa_rule", entityId: targetVisa.id, field: "visa_fee", oldValue: targetVisa.visa_fee, newValue: visa.feeText, isConflict: Boolean(targetVisa.visa_fee), emailId });
  }
  if (visa.financialRequirement && visa.financialRequirement !== targetVisa.financial_requirement) {
    await upsertCatalogSuggestion(admin, { entityType: "visa_rule", entityId: targetVisa.id, field: "financial_requirement", oldValue: targetVisa.financial_requirement, newValue: visa.financialRequirement, isConflict: Boolean(targetVisa.financial_requirement), emailId });
  }
}

async function findTargetScholarshipId(
  admin: SupabaseClient<Database>,
  studentId: string,
  universityId: string | null,
): Promise<string | null> {
  if (universityId) {
    const { data: uniSch } = await admin.from("scholarships").select("id").eq("university_id", universityId).eq("is_active", true).limit(2);
    if (uniSch?.length === 1) return uniSch[0].id;
  }
  const { data: stuSch } = await admin.from("student_files").select("scholarship_id").eq("student_id", studentId).eq("kind", "scholarship").not("scholarship_id", "is", null).limit(2);
  return stuSch?.length === 1 ? stuSch[0].scholarship_id : null;
}

function buildDeadlineSuggestionText(deadlines: CatalogExtractionOutput["deadlines"]): string | null {
  const first = deadlines[0];
  if (!first) return null;
  return first.label ? `${first.label}: ${first.date}` : first.date;
}

export async function emitScholarshipSuggestions(
  admin: SupabaseClient<Database>,
  params: {
    studentId: string;
    universityId: string | null;
    emailId: string;
    summary: string;
    cat: CatalogExtractionOutput | null;
  },
) {
  const cat = params.cat;
  if (!cat || !/scholarship|bourse|stipend|grant|منحة/i.test(`${cat.senderOffice ?? ""} ${params.summary}`)) return;

  const scholarshipId = await findTargetScholarshipId(admin, params.studentId, params.universityId);
  if (!scholarshipId) return;
  const { data: sch } = await admin.from("scholarships").select("id, deadline_text, url").eq("id", scholarshipId).maybeSingle();
  if (!sch) return;

  const nextDeadline = buildDeadlineSuggestionText(cat.deadlines);
  if (nextDeadline && nextDeadline !== sch.deadline_text) {
    await upsertCatalogSuggestion(admin, { entityType: "scholarship", entityId: sch.id, field: "deadline_text", oldValue: sch.deadline_text, newValue: nextDeadline, isConflict: Boolean(sch.deadline_text), emailId: params.emailId });
  }
  if (cat.applicationUrl && cat.applicationUrl !== sch.url) {
    await upsertCatalogSuggestion(admin, { entityType: "scholarship", entityId: sch.id, field: "url", oldValue: sch.url, newValue: cat.applicationUrl, isConflict: Boolean(sch.url), emailId: params.emailId });
  }
  if (cat.requiredDocuments.length > 0) {
    await upsertCatalogSuggestion(admin, { entityType: "scholarship", entityId: sch.id, field: "required_documents", oldValue: null, newValue: cat.requiredDocuments, isConflict: false, emailId: params.emailId });
  }
}
