"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { isIdentityAiSwitchEnabled, isOfficialAnthropicBaseUrl } from "@/lib/ai";
import type { Database } from "@/lib/supabase/database.types";
import { STUDENT_FILES_BUCKET } from "@/lib/supabase/storage";
import { readPassportOrIdWithAi, type PassportReadResult } from "./identity-reader";
import { pdfFieldMappingBoxSchema, studentIdentityInputSchema } from "./schemas";
import type { PdfFormFieldBox, StudentIdentityRecord } from "./types";

type IdentityRow = Database["public"]["Tables"]["student_identity"]["Row"];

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

function orNull<T>(v: T | undefined): T | null {
  return v === undefined ? null : v;
}

function buildIdentityUpsert(d: z.infer<typeof studentIdentityInputSchema>, userId: string) {
  return {
    student_id: d.studentId, birth_date: orNull(d.birthDate), birth_place: orNull(d.birthPlace),
    birth_country: orNull(d.birthCountry), nationality: orNull(d.nationality), sex: orNull(d.sex),
    marital_status: orNull(d.maritalStatus), father_name: orNull(d.fatherName), mother_name: orNull(d.motherName),
    national_id_number: orNull(d.nationalIdNumber), passport_issue_date: orNull(d.passportIssueDate),
    passport_issuing_authority: orNull(d.passportIssuingAuthority), ai_consent_on: orNull(d.aiConsentOn),
    confirmed_by: userId, confirmed_at: new Date().toISOString(),
  };
}

export async function saveStudentIdentityAction(raw: unknown): Promise<{ errorKey?: string }> {
  const parsed = studentIdentityInputSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: canEdit } = await session.supabase.rpc("can_edit_student", { target_student_id: parsed.data.studentId });
  if (!canEdit) return { errorKey: "forbidden" };
  const { error } = await session.supabase.from("student_identity").upsert(buildIdentityUpsert(parsed.data, session.user.id), { onConflict: "student_id" });
  if (error) return { errorKey: "saveFailed" };
  revalidatePath(`/${parsed.data.locale}/students/${parsed.data.studentId}`);
  return {};
}

const readPassportSchema = z.object({
  studentId: z.string().uuid(), storagePath: z.string().min(5).max(300),
  mediaType: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]),
  docCode: z.enum(["passport", "id_card", "cin", "national_id"]), locale: z.enum(["fr", "en", "ar"]),
});

function classifyReadError(err: unknown): string {
  const msg = err instanceof Error ? err.message : "";
  if (/not configured/i.test(msg)) return "aiNotConfigured";
  return /budget/i.test(msg) ? "aiPaused" : "readFailed";
}

async function checkIdentityReadPreconditions(studentId: string, storagePath: string) {
  if (!storagePath.startsWith(`${studentId}/`)) return "forbidden";
  if (!isIdentityAiSwitchEnabled()) return "identityAiDisabled";
  return isOfficialAnthropicBaseUrl() ? null : "identityThirdPartyBlocked";
}

export async function readPassportDocumentAction(raw: unknown): Promise<{ errorKey?: string; previewUrl?: string; result?: PassportReadResult }> {
  const parsed = readPassportSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const d = parsed.data;
  const session = await requireUser({ locale: d.locale, mode: "action" });
  const { data: canEdit } = await session.supabase.rpc("can_edit_student", { target_student_id: d.studentId });
  if (!canEdit) return { errorKey: "forbidden" };
  const preErr = await checkIdentityReadPreconditions(d.studentId, d.storagePath);
  if (preErr) return { errorKey: preErr };

  const [stuRes, idRes] = await Promise.all([
    session.supabase.from("students").select("first_name, last_name, passport_number, passport_expiry").eq("id", d.studentId).single(),
    session.supabase.from("student_identity").select("*").eq("student_id", d.studentId).maybeSingle(),
  ]);
  const identity = mapDbIdentity(idRes.data);
  if (!stuRes.data) return { errorKey: "notFound" };
  if (!identity?.aiConsentOn) return { errorKey: "consentRequired" };

  const [dlRes, signedRes] = await Promise.all([
    session.supabase.storage.from(STUDENT_FILES_BUCKET).download(d.storagePath),
    session.supabase.storage.from(STUDENT_FILES_BUCKET).createSignedUrl(d.storagePath, 180),
  ]);
  if (dlRes.error || !dlRes.data) return { errorKey: "downloadFailed" };

  try {
    const result = await readPassportOrIdWithAi({
      fileBytes: new Uint8Array(await dlRes.data.arrayBuffer()), mediaType: d.mediaType, docCode: d.docCode,
      currentStudent: { firstName: stuRes.data.first_name, lastName: stuRes.data.last_name, passportNumber: stuRes.data.passport_number, passportExpiry: stuRes.data.passport_expiry },
      currentIdentity: identity, supabase: session.supabase, userId: session.user.id,
    });
    await session.supabase.rpc("log_activity", { p_action: "identity_ai_read", p_entity: "student_identity", p_entity_id: d.studentId, p_student_id: d.studentId, p_details: { doc_code: d.docCode, mrz_detected: result.mrz.detected, mrz_valid: result.mrz.valid } });
    return { result, previewUrl: signedRes.data?.signedUrl };
  } catch (err) {
    return { errorKey: classifyReadError(err) };
  }
}

const confirmIdentitySchema = studentIdentityInputSchema.extend({
  firstName: z.string().trim().max(120).optional(), lastName: z.string().trim().max(120).optional(),
  passportNumber: z.string().trim().max(60).nullable().optional(), passportExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function confirmPassportIdentityAction(raw: unknown): Promise<{ errorKey?: string }> {
  const parsed = confirmIdentitySchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const d = parsed.data;
  const session = await requireUser({ locale: d.locale, mode: "action" });
  const { data: canEdit } = await session.supabase.rpc("can_edit_student", { target_student_id: d.studentId });
  if (!canEdit) return { errorKey: "forbidden" };
  const studentPatch: Database["public"]["Tables"]["students"]["Update"] = {};
  if (d.firstName) studentPatch.first_name = d.firstName;
  if (d.lastName) studentPatch.last_name = d.lastName;
  if (d.passportNumber !== undefined) studentPatch.passport_number = d.passportNumber;
  if (d.passportExpiry !== undefined) studentPatch.passport_expiry = d.passportExpiry;
  if (Object.keys(studentPatch).length > 0) {
    const { error: stuErr } = await session.supabase.from("students").update(studentPatch).eq("id", d.studentId);
    if (stuErr) return { errorKey: "saveFailed" };
  }
  return saveStudentIdentityAction(d);
}

const saveMappingSchema = z.object({ templateId: z.string().uuid(), mapping: z.array(pdfFieldMappingBoxSchema).max(250), locale: z.enum(["fr", "en", "ar"]) });

export async function saveTemplateMappingAction(raw: { templateId: string; mapping: PdfFormFieldBox[]; locale: string }): Promise<{ errorKey?: string }> {
  const parsed = saveMappingSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase.from("pdf_form_templates").update({ mapping: parsed.data.mapping }).eq("id", parsed.data.templateId);
  return error ? { errorKey: "saveFailed" } : {};
}

const deleteSavedFormSchema = z.object({ formId: z.string().uuid(), studentId: z.string().uuid(), storagePath: z.string().min(5), locale: z.enum(["fr", "en", "ar"]) });

export async function deleteSavedStudentFormAction(input: { formId: string; studentId: string; storagePath: string; locale: string }): Promise<{ errorKey?: string }> {
  const parsed = deleteSavedFormSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: canEdit } = await session.supabase.rpc("can_edit_student", { target_student_id: parsed.data.studentId });
  if (!canEdit) return { errorKey: "forbidden" };
  const { error } = await session.supabase.from("student_saved_forms").delete().eq("id", parsed.data.formId).eq("student_id", parsed.data.studentId);
  if (error) return { errorKey: "deleteFailed" };
  await session.supabase.storage.from(STUDENT_FILES_BUCKET).remove([parsed.data.storagePath]);
  revalidatePath(`/${parsed.data.locale}/students/${parsed.data.studentId}/forms`);
  return {};
}
