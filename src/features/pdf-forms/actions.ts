"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { isIdentityAiSwitchEnabled, isOfficialAnthropicBaseUrl } from "@/lib/ai";
import type { Database } from "@/lib/supabase/database.types";
import { STUDENT_FILES_BUCKET } from "@/lib/supabase/storage";
import { mapEmptyPdfFormWithAi } from "./form-mapper";
import { STUDENT_IDENTITY_COLUMNS } from "./identity-columns";
import { readPassportOrIdWithAi, type PassportReadResult } from "./identity-reader";
import { inspectUploadedPdf } from "./pdf-inspect";
import { confirmPassportIdentitySchema, pdfFieldMappingBoxSchema, studentIdentityInputSchema } from "./schemas";
import type { MappingStatus, PdfFormFieldBox, StudentIdentityRecord } from "./types";

type IdentityRow = Omit<Database["public"]["Tables"]["student_identity"]["Row"], "created_at" | "updated_at">;
type IdentityUpdate = Database["public"]["Tables"]["student_identity"]["Update"];

const READABLE_ID_CODES = new Set(["passport", "id_card", "cin", "national_id"]);
const READABLE_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const PDF_TEMPLATES_BUCKET = "pdf-templates";

function mapDbIdentity(row: IdentityRow | null): StudentIdentityRecord | null {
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

const IDENTITY_FIELD_MAP: Array<[keyof z.infer<typeof studentIdentityInputSchema>, keyof IdentityUpdate]> = [
  ["birthDate", "birth_date"], ["birthPlace", "birth_place"], ["birthCountry", "birth_country"],
  ["nationality", "nationality"], ["sex", "sex"], ["maritalStatus", "marital_status"],
  ["fatherName", "father_name"], ["motherName", "mother_name"], ["nationalIdNumber", "national_id_number"],
  ["passportIssueDate", "passport_issue_date"], ["passportIssuingAuthority", "passport_issuing_authority"],
  ["aiConsentOn", "ai_consent_on"],
];

function buildIdentityPatch(d: Partial<z.infer<typeof studentIdentityInputSchema>>, userId: string): IdentityUpdate {
  const patch: IdentityUpdate = { confirmed_by: userId, confirmed_at: new Date().toISOString() };
  for (const [inputKey, col] of IDENTITY_FIELD_MAP) {
    if (Object.prototype.hasOwnProperty.call(d, inputKey) && d[inputKey] !== undefined) {
      (patch as Record<string, unknown>)[col] = d[inputKey];
    }
  }
  return patch;
}

async function applyIdentityPatch(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], studentId: string, patch: IdentityUpdate): Promise<{ errorKey?: string }> {
  const { data: updated, error: updErr } = await supabase.from("student_identity").update(patch).eq("student_id", studentId).select("student_id").maybeSingle();
  if (updErr) return { errorKey: "saveFailed" };
  if (updated) return {};
  const { data: inserted, error: insErr } = await supabase.from("student_identity").insert({ student_id: studentId, ...patch }).select("student_id").maybeSingle();
  return insErr || !inserted ? { errorKey: "saveFailed" } : {};
}

export async function saveStudentIdentityAction(raw: unknown): Promise<{ errorKey?: string }> {
  const parsed = studentIdentityInputSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: canEdit } = await session.supabase.rpc("can_edit_student", { target_student_id: parsed.data.studentId });
  if (!canEdit) return { errorKey: "forbidden" };
  const res = await applyIdentityPatch(session.supabase, parsed.data.studentId, buildIdentityPatch(parsed.data, session.user.id));
  if (res.errorKey) return res;
  revalidatePath(`/${parsed.data.locale}/students/${parsed.data.studentId}`);
  return {};
}

function classifyReadError(err: unknown): string {
  const msg = err instanceof Error ? err.message : "";
  if (/not configured/i.test(msg)) return "aiNotConfigured";
  return /budget/i.test(msg) ? "aiPaused" : "readFailed";
}

function validateIdFileRow(fileRow: { student_id: string; storage_path: string; mime_type: string; student_documents: unknown } | null) {
  if (!fileRow) return { errorKey: "notFound" as const };
  const sd = fileRow.student_documents as { document_types: { code: string } };
  if (!READABLE_ID_CODES.has(sd.document_types.code)) return { errorKey: "notIdentityDocument" as const };
  if (!READABLE_MIME_TYPES.has(fileRow.mime_type)) return { errorKey: "unsupportedMedia" as const };
  if (!fileRow.storage_path.startsWith(`${fileRow.student_id}/`)) return { errorKey: "forbidden" as const };
  return { studentId: fileRow.student_id, storagePath: fileRow.storage_path, mimeType: fileRow.mime_type, docCode: sd.document_types.code as "passport" | "id_card" | "cin" | "national_id" };
}

async function ensureReadAllowed(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], studentId: string): Promise<string | null> {
  const { data: canEdit } = await supabase.rpc("can_edit_student", { target_student_id: studentId });
  if (!canEdit) return "forbidden";
  if (!isIdentityAiSwitchEnabled()) return "identityAiDisabled";
  return isOfficialAnthropicBaseUrl() ? null : "identityThirdPartyBlocked";
}

const readPassportSchema = z.object({ documentFileId: z.string().uuid(), locale: z.enum(["fr", "en", "ar"]) });

/** A10: Accepts ONLY documentFileId; server reads doc type, path, and student from DB before any AI call. */
export async function readPassportDocumentAction(raw: unknown): Promise<{ errorKey?: string; previewUrl?: string; mimeType?: string; result?: PassportReadResult }> {
  const parsed = readPassportSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: fileRow } = await session.supabase.from("document_files")
    .select("id, student_id, storage_path, mime_type, student_documents!inner(student_id, document_types!inner(code))")
    .eq("id", parsed.data.documentFileId).maybeSingle();
  const checked = validateIdFileRow(fileRow);
  if ("errorKey" in checked) return checked;
  const denied = await ensureReadAllowed(session.supabase, checked.studentId);
  if (denied) return { errorKey: denied };

  const [stuRes, idRes] = await Promise.all([
    session.supabase.from("students").select("first_name, last_name, passport_number, passport_expiry").eq("id", checked.studentId).single(),
    session.supabase.from("student_identity").select(STUDENT_IDENTITY_COLUMNS).eq("student_id", checked.studentId).maybeSingle(),
  ]);
  const identity = mapDbIdentity(idRes.data);
  if (!stuRes.data) return { errorKey: "notFound" };
  if (!identity?.aiConsentOn) return { errorKey: "consentRequired" };

  const [dlRes, signedRes] = await Promise.all([
    session.supabase.storage.from(STUDENT_FILES_BUCKET).download(checked.storagePath),
    session.supabase.storage.from(STUDENT_FILES_BUCKET).createSignedUrl(checked.storagePath, 180),
  ]);
  if (dlRes.error || !dlRes.data) return { errorKey: "downloadFailed" };
  try {
    const result = await readPassportOrIdWithAi({
      fileBytes: new Uint8Array(await dlRes.data.arrayBuffer()), mediaType: checked.mimeType, docCode: checked.docCode,
      currentStudent: { firstName: stuRes.data.first_name, lastName: stuRes.data.last_name, passportNumber: stuRes.data.passport_number, passportExpiry: stuRes.data.passport_expiry },
      currentIdentity: identity, supabase: session.supabase, userId: session.user.id,
    });
    await session.supabase.rpc("log_activity", { p_action: "identity_ai_read", p_entity: "student_identity", p_entity_id: checked.studentId, p_student_id: checked.studentId, p_details: { doc_code: checked.docCode, mrz_detected: result.mrz.detected, mrz_valid: result.mrz.valid, mrz_mismatches: result.mrzMismatches.length } });
    return { result, previewUrl: signedRes.data?.signedUrl, mimeType: checked.mimeType };
  } catch (err) {
    return { errorKey: classifyReadError(err) };
  }
}

export async function confirmPassportIdentityAction(raw: unknown): Promise<{ errorKey?: string }> {
  const parsed = confirmPassportIdentitySchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const d = parsed.data;
  const session = await requireUser({ locale: d.locale, mode: "action" });
  const { data: canEdit } = await session.supabase.rpc("can_edit_student", { target_student_id: d.studentId });
  if (!canEdit) return { errorKey: "forbidden" };

  const studentPatch: Database["public"]["Tables"]["students"]["Update"] = {};
  if (d.firstName) studentPatch.first_name = d.firstName;
  if (d.lastName) studentPatch.last_name = d.lastName;
  if (d.passportNumber) studentPatch.passport_number = d.passportNumber;
  if (d.passportExpiry) studentPatch.passport_expiry = d.passportExpiry;
  if (Object.keys(studentPatch).length > 0) {
    const { data: stuRow, error: stuErr } = await session.supabase.from("students").update(studentPatch).eq("id", d.studentId).select("id").maybeSingle();
    if (stuErr || !stuRow) return { errorKey: "saveFailed" };
  }
  const patch = buildIdentityPatch(d, session.user.id);
  delete patch.ai_consent_on;
  delete patch.marital_status;
  if (Object.keys(patch).length > 2) {
    const res = await applyIdentityPatch(session.supabase, d.studentId, patch);
    if (res.errorKey) return res;
  }
  revalidatePath(`/${d.locale}/students/${d.studentId}`);
  return {};
}

const saveMappingSchema = z.object({ templateId: z.string().uuid(), mapping: z.array(pdfFieldMappingBoxSchema).max(250), locale: z.enum(["fr", "en", "ar"]) });

export async function saveTemplateMappingAction(raw: { templateId: string; mapping: PdfFormFieldBox[]; locale: string }): Promise<{ errorKey?: string }> {
  const parsed = saveMappingSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: updated, error } = await session.supabase
    .from("pdf_form_templates")
    .update({ mapping: parsed.data.mapping as unknown as Database["public"]["Tables"]["pdf_form_templates"]["Update"]["mapping"], mapping_status: parsed.data.mapping.length > 0 ? "ready" : "pending", mapping_error: null, mapping_edited_by_human: true })
    .eq("id", parsed.data.templateId).select("id").maybeSingle();
  if (error) return { errorKey: "saveFailed" };
  return updated ? {} : { errorKey: "forbidden" };
}

async function runRemapForTemplate(session: Awaited<ReturnType<typeof requireUser>>, tplId: string, storagePath: string) {
  const { data: blob, error: dlErr } = await session.supabase.storage.from(PDF_TEMPLATES_BUCKET).download(storagePath);
  if (dlErr || !blob) return { errorKey: "downloadFailed" };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const inspected = await inspectUploadedPdf(bytes);
  if (!inspected.ok) return { errorKey: "invalidPdf" };
  if (inspected.looksPrefilled) return { errorKey: "prefilledBlocked" };
  try {
    const mapped = await mapEmptyPdfFormWithAi({
      formType: inspected.formType, inspectedFields: inspected.fields, candidates: inspected.candidates,
      scannedPages: inspected.scannedPages, pageTexts: inspected.pageTexts, pdfBytes: bytes,
      supabase: session.supabase, userId: session.user.id,
    });
    const { data: upd, error: updErr } = await session.supabase.from("pdf_form_templates")
      .update({ mapping: mapped.mapping as unknown as Database["public"]["Tables"]["pdf_form_templates"]["Update"]["mapping"], mapping_status: mapped.mappingStatus, mapping_error: null, mapping_edited_by_human: false, ai_model: mapped.modelId, ai_mapped_at: new Date().toISOString() })
      .eq("id", tplId).select("id").maybeSingle();
    if (updErr) return { errorKey: "saveFailed" };
    return upd ? { mapping: mapped.mapping, mappingStatus: mapped.mappingStatus, mappingError: null } : { errorKey: "forbidden" };
  } catch (err) {
    const msg = (err instanceof Error ? err.message : "AI mapping failed").slice(0, 300);
    await session.supabase.from("pdf_form_templates").update({ mapping_status: "failed", mapping_error: msg }).eq("id", tplId).select("id").maybeSingle();
    return { errorKey: classifyReadError(err), mappingStatus: "failed" as MappingStatus, mappingError: msg };
  }
}

const remapSchema = z.object({ templateId: z.string().uuid(), confirmOverwrite: z.boolean().default(false), locale: z.enum(["fr", "en", "ar"]) });

export async function remapTemplateWithAiAction(raw: unknown): Promise<{ errorKey?: string; needsConfirmation?: boolean; mapping?: PdfFormFieldBox[]; mappingStatus?: MappingStatus; mappingError?: string | null }> {
  const parsed = remapSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: tpl } = await session.supabase.from("pdf_form_templates").select("id, storage_path, mapping_edited_by_human").eq("id", parsed.data.templateId).maybeSingle();
  if (!tpl) return { errorKey: "notFound" };
  if (tpl.mapping_edited_by_human && !parsed.data.confirmOverwrite) return { needsConfirmation: true };
  return runRemapForTemplate(session, tpl.id, tpl.storage_path);
}

const deleteSavedFormSchema = z.object({ formId: z.string().uuid(), locale: z.enum(["fr", "en", "ar"]) });

export async function deleteSavedStudentFormAction(input: { formId: string; locale: string }): Promise<{ errorKey?: string }> {
  const parsed = deleteSavedFormSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: formRow } = await session.supabase.from("student_saved_forms").select("id, student_id, storage_path, form_name").eq("id", parsed.data.formId).maybeSingle();
  if (!formRow) return { errorKey: "notFound" };
  const { data: canEdit } = await session.supabase.rpc("can_edit_student", { target_student_id: formRow.student_id });
  if (!canEdit) return { errorKey: "forbidden" };
  const { data: deleted, error } = await session.supabase.from("student_saved_forms").delete().eq("id", formRow.id).select("id").maybeSingle();
  if (error) return { errorKey: "deleteFailed" };
  if (!deleted) return { errorKey: "forbidden" };
  await session.supabase.storage.from(STUDENT_FILES_BUCKET).remove([formRow.storage_path]);
  await session.supabase.rpc("log_activity", { p_action: "pdf_form_deleted", p_entity: "student_saved_forms", p_entity_id: formRow.id, p_student_id: formRow.student_id, p_details: { form_name: formRow.form_name } });
  revalidatePath(`/${parsed.data.locale}/students/${formRow.student_id}/forms`);
  return {};
}
