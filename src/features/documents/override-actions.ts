"use server";

import type { AppLocale } from "@/i18n/routing";
import { requireAdmin, requireUser } from "@/lib/auth";
import { loadEditableStudentDocument, revalidateDocumentPaths } from "./action-helpers";
import {
  addManualDocumentSchema,
  createInlineDocumentTypeSchema,
  deleteManualDocumentSchema,
  setDocumentExcludedSchema,
  updateDocumentSettingsSchema,
} from "./override-schemas";
import type { DocumentActionErrorKey, DocumentMutationResult } from "./types";

function mapOverrideError(message: string): DocumentActionErrorKey {
  const lower = message.toLowerCase();
  if (lower.includes("forbidden")) return "forbiddenEdit";
  if (lower.includes("not found")) return "notFound";
  if (lower.includes("exclusion reason")) return "exclusionReasonRequired";
  if (lower.includes("has files")) return "hasFilesCannotDelete";
  if (lower.includes("required list document")) return "requiredCannotDelete";
  return "actionFailed";
}

export async function addManualStudentDocumentAction(input: {
  studentFileId: string;
  documentTypeId: string;
  isRequired: boolean;
  needsTranslation: boolean;
  note?: string;
  yearLabel?: string;
  locale: AppLocale;
}): Promise<DocumentMutationResult & { documentId?: string }> {
  const parsed = addManualDocumentSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { data: fileRow } = await session.supabase
    .from("student_files")
    .select("id, student_id")
    .eq("id", parsed.data.studentFileId)
    .maybeSingle();
  if (!fileRow) return { errorKey: "notFound" };

  const { data: docId, error } = await session.supabase.rpc("add_manual_student_document", {
    p_student_file_id: parsed.data.studentFileId,
    p_document_type_id: parsed.data.documentTypeId,
    p_is_required: parsed.data.isRequired,
    p_needs_translation: parsed.data.needsTranslation,
    p_note: parsed.data.note || undefined,
    p_year_label: parsed.data.yearLabel || undefined,
  });
  if (error || !docId) return { errorKey: mapOverrideError(error?.message ?? "") };

  revalidateDocumentPaths(fileRow.student_id);
  return { ok: true, documentId: docId };
}

export async function updateStudentDocumentSettingsAction(input: {
  studentDocumentId: string;
  isRequired: boolean;
  needsTranslation: boolean;
  note?: string;
  locale: AppLocale;
}): Promise<DocumentMutationResult> {
  const parsed = updateDocumentSettingsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudentDocument(session, parsed.data.studentDocumentId);
  if (!access.ok) return { errorKey: access.errorKey };

  const { error } = await session.supabase.rpc("update_student_document_settings", {
    p_student_document_id: parsed.data.studentDocumentId,
    p_is_required: parsed.data.isRequired,
    p_needs_translation: parsed.data.needsTranslation,
    p_note: parsed.data.note || undefined,
  });
  if (error) return { errorKey: mapOverrideError(error.message) };

  revalidateDocumentPaths(access.doc.student_id);
  return { ok: true };
}

export async function setStudentDocumentExcludedAction(input: {
  studentDocumentId: string;
  excluded: boolean;
  reason?: string;
  locale: AppLocale;
}): Promise<DocumentMutationResult> {
  const parsed = setDocumentExcludedSchema.safeParse(input);
  if (!parsed.success) {
    const isReason = parsed.error.issues.some((i) => i.message === "exclusionReasonRequired");
    return { errorKey: isReason ? "exclusionReasonRequired" : "invalidInput" };
  }

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudentDocument(session, parsed.data.studentDocumentId);
  if (!access.ok) return { errorKey: access.errorKey };

  const { error } = await session.supabase.rpc("set_student_document_excluded", {
    p_student_document_id: parsed.data.studentDocumentId,
    p_excluded: parsed.data.excluded,
    p_reason: parsed.data.excluded ? parsed.data.reason : undefined,
  });
  if (error) return { errorKey: mapOverrideError(error.message) };

  revalidateDocumentPaths(access.doc.student_id);
  return { ok: true };
}

export async function deleteManualStudentDocumentAction(input: {
  studentDocumentId: string;
  locale: AppLocale;
}): Promise<DocumentMutationResult> {
  const parsed = deleteManualDocumentSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudentDocument(session, parsed.data.studentDocumentId);
  if (!access.ok) return { errorKey: access.errorKey };

  const { error } = await session.supabase.rpc("delete_manual_student_document", {
    p_student_document_id: parsed.data.studentDocumentId,
  });
  if (error) return { errorKey: mapOverrideError(error.message) };

  revalidateDocumentPaths(access.doc.student_id);
  return { ok: true };
}

export async function createInlineDocumentTypeAction(input: {
  nameFr: string;
  nameEn: string;
  nameAr: string;
  onePerYear?: boolean;
  isSensitive?: boolean;
  locale: AppLocale;
}): Promise<DocumentMutationResult & { documentTypeId?: string }> {
  const parsed = createInlineDocumentTypeSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const { data: typeId, error } = await session.supabase.rpc("create_inline_document_type", {
    p_name_fr: parsed.data.nameFr,
    p_name_en: parsed.data.nameEn,
    p_name_ar: parsed.data.nameAr,
    p_one_per_year: Boolean(parsed.data.onePerYear),
    p_is_sensitive: Boolean(parsed.data.isSensitive),
  });
  if (error || !typeId) return { errorKey: mapOverrideError(error?.message ?? "") };
  return { ok: true, documentTypeId: typeId };
}
