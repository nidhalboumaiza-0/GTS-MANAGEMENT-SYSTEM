import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { STUDENT_FILES_BUCKET } from "@/lib/supabase/storage";
import { fillPdfTemplateBytes } from "./fill-pdf";
import { STUDENT_IDENTITY_COLUMNS } from "./identity-columns";
import { getVerifiedPresetByHash } from "./presets/cerfa-14571-06";
import type { PdfFillContext, PdfFillOutcome, PdfFormFieldBox, StudentIdentityRecord } from "./types";

const PDF_TEMPLATES_BUCKET = "pdf-templates";

function mapIdentityRow(row: Omit<Database["public"]["Tables"]["student_identity"]["Row"], "created_at" | "updated_at"> | null): StudentIdentityRecord | null {
  if (!row) return null;
  return {
    studentId: row.student_id, birthDate: row.birth_date, birthPlace: row.birth_place,
    birthCountry: row.birth_country, nationality: row.nationality,
    sex: row.sex as StudentIdentityRecord["sex"], maritalStatus: row.marital_status as StudentIdentityRecord["maritalStatus"],
    fatherName: row.father_name, motherName: row.mother_name, nationalIdNumber: row.national_id_number,
    passportIssueDate: row.passport_issue_date, passportIssuingAuthority: row.passport_issuing_authority,
    aiConsentOn: row.ai_consent_on, confirmedBy: row.confirmed_by, confirmedAt: row.confirmed_at,
  };
}

async function loadAgencyContext(supabase: SupabaseClient<Database>): Promise<PdfFillContext["agency"]> {
  const { data } = await supabase.from("app_settings").select("key, value").in("key", ["agency_name", "agency_email", "agency_phone", "agency_address", "agency_city"]);
  const map = new Map<string, string>();
  for (const r of data ?? []) if (typeof r.value === "string") map.set(r.key, r.value);
  return { name: map.get("agency_name") ?? "GTS Solution", email: map.get("agency_email") ?? null, phone: map.get("agency_phone") ?? null, address: map.get("agency_address") ?? null, city: map.get("agency_city") ?? null };
}

function pickStr(val: string | null | undefined): string | null {
  return val ?? null;
}

function formatAppRow(
  data: { id: string; applied_on: string | null; universities: unknown; university_programs: unknown },
  contact: { email: string | null; phone: string | null } | null,
): PdfFillContext["application"] {
  const uni = (data.universities ?? {}) as { name?: string; city?: string; countries?: { name_fr?: string } | null };
  const prog = (data.university_programs ?? {}) as { name?: string };
  return {
    id: data.id,
    universityName: pickStr(uni.name),
    universityCity: pickStr(uni.city),
    universityCountryFr: pickStr(uni.countries?.name_fr),
    universityAddress: pickStr(uni.city),
    universityEmail: pickStr(contact?.email),
    universityPhone: pickStr(contact?.phone),
    programName: pickStr(prog.name),
    appliedOn: pickStr(data.applied_on),
  };
}

async function loadAppContext(supabase: SupabaseClient<Database>, studentId: string, applicationId: string | null | undefined): Promise<PdfFillContext["application"]> {
  if (!applicationId) return null;
  const { data } = await supabase
    .from("applications")
    .select("id, applied_on, university_id, universities!applications_university_id_fkey(name, city, countries(name_fr)), university_programs(name)")
    .eq("id", applicationId).eq("student_id", studentId).maybeSingle();
  if (!data) return null;
  const contactRes = data.university_id
    ? await supabase.from("university_contacts").select("email, phone").eq("university_id", data.university_id).eq("is_active", true).order("last_seen_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle()
    : null;
  return formatAppRow(data, contactRes?.data ?? null);
}

async function loadFillContext(supabase: SupabaseClient<Database>, studentId: string, applicationId: string | null | undefined, overrides?: Record<string, string>): Promise<PdfFillContext> {
  const [stuRes, idRes, appCtx, agency] = await Promise.all([
    supabase.from("students").select("id, first_name, last_name, name_ar, email, application_email, phone, address, passport_number, passport_expiry, countries(code, name_fr), levels(name_fr), study_fields(name_fr)").eq("id", studentId).single(),
    supabase.from("student_identity").select(STUDENT_IDENTITY_COLUMNS).eq("student_id", studentId).maybeSingle(),
    loadAppContext(supabase, studentId, applicationId),
    loadAgencyContext(supabase),
  ]);
  if (stuRes.error || !stuRes.data) throw new Error("Student not found or access denied");
  const s = stuRes.data;
  const c = s.countries as { code?: string; name_fr?: string } | null;
  return {
    student: {
      id: s.id, firstName: s.first_name, lastName: s.last_name, nameAr: s.name_ar, email: s.email,
      applicationEmail: s.application_email, phone: s.phone, address: s.address,
      passportNumber: s.passport_number, passportExpiry: s.passport_expiry,
      countryCode: c?.code ?? null, countryNameFr: c?.name_fr ?? null,
      levelNameFr: (s.levels as { name_fr?: string } | null)?.name_fr ?? null,
      desiredFieldNameFr: (s.study_fields as { name_fr?: string } | null)?.name_fr ?? null,
    },
    identity: mapIdentityRow(idRes.data),
    application: appCtx,
    agency,
    overrides,
  };
}

export interface FillStudentFormResult extends PdfFillOutcome {
  templateId: string;
  templateName: string;
  savedFormId?: string;
  savedPath?: string;
}

async function persistFilledPdf(params: { supabase: SupabaseClient<Database>; actorUserId: string; studentId: string; templateId: string; templateName: string; applicationId?: string | null; pdfBytes: Uint8Array }) {
  const storagePath = `${params.studentId}/forms/${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await params.supabase.storage.from(STUDENT_FILES_BUCKET).upload(storagePath, params.pdfBytes, { contentType: "application/pdf", upsert: false });
  if (upErr) throw new Error(`Failed saving filled PDF: ${upErr.message}`);
  const { data: savedRow, error: insErr } = await params.supabase.from("student_saved_forms").insert({ student_id: params.studentId, template_id: params.templateId, application_id: params.applicationId ?? null, form_name: params.templateName, storage_path: storagePath, created_by: params.actorUserId }).select("id").single();
  if (insErr || !savedRow) throw new Error(`Failed recording saved form: ${insErr?.message ?? "no row"}`);
  await params.supabase.rpc("log_activity", { p_action: "pdf_form_saved", p_entity: "student_saved_forms", p_entity_id: savedRow.id, p_student_id: params.studentId, p_details: { form_name: params.templateName, template_id: params.templateId } });
  return { savedFormId: savedRow.id, savedPath: storagePath };
}

function resolveEffectiveMapping(tpl: { file_hash: string; form_type: string; mapping: unknown; mapping_edited_by_human: boolean }, override?: PdfFormFieldBox[]) {
  const preset = !tpl.mapping_edited_by_human ? getVerifiedPresetByHash(tpl.file_hash) : null;
  const mapping = override ?? preset?.mapping ?? (Array.isArray(tpl.mapping) ? (tpl.mapping as unknown as PdfFormFieldBox[]) : []);
  const formType: "fillable" | "flat" = preset ? "flat" : (tpl.form_type as "fillable" | "flat");
  return { mapping, formType };
}

export async function fillStudentPdfForm(params: {
  supabase: SupabaseClient<Database>; actorUserId: string; studentId: string; templateId: string;
  applicationId?: string | null; overrides?: Record<string, string>; mappingOverride?: PdfFormFieldBox[]; saveToStudentFile?: boolean;
}): Promise<FillStudentFormResult> {
  const { supabase } = params;
  const { data: tpl, error: tplErr } = await supabase
    .from("pdf_form_templates")
    .select("id, name, storage_path, form_type, file_hash, mapping, mapping_edited_by_human")
    .eq("id", params.templateId).single();
  if (tplErr || !tpl) throw new Error("Form template not found");
  if (params.saveToStudentFile) {
    const { data: canEdit } = await supabase.rpc("can_edit_student", { target_student_id: params.studentId });
    if (!canEdit) throw new Error("Forbidden");
  }
  const [blobRes, context] = await Promise.all([supabase.storage.from(PDF_TEMPLATES_BUCKET).download(tpl.storage_path), loadFillContext(supabase, params.studentId, params.applicationId, params.overrides)]);
  if (blobRes.error || !blobRes.data) throw new Error("Failed downloading form template");
  // A5: Always fill unedited official presets with verified coordinates even if RLS blocked updating an older row.
  const { mapping, formType } = resolveEffectiveMapping(tpl, params.mappingOverride);
  const outcome = await fillPdfTemplateBytes({ templateBytes: new Uint8Array(await blobRes.data.arrayBuffer()), formType, mapping, context });
  await supabase.rpc("log_activity", { p_action: "pdf_form_filled", p_entity: "pdf_form_templates", p_entity_id: tpl.id, p_student_id: params.studentId, p_details: { form_name: tpl.name, filled_count: outcome.filledCount, missing_count: outcome.missingFields.length } });
  if (!params.saveToStudentFile) return { ...outcome, templateId: tpl.id, templateName: tpl.name };
  const saved = await persistFilledPdf({ supabase, actorUserId: params.actorUserId, studentId: params.studentId, templateId: tpl.id, templateName: tpl.name, applicationId: params.applicationId, pdfBytes: outcome.pdfBytes });
  return { ...outcome, templateId: tpl.id, templateName: tpl.name, ...saved };
}
