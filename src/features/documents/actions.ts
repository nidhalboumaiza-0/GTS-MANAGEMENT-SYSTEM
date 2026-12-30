"use server";

import crypto from "node:crypto";
import type { AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import {
  autoAdvanceStatusAfterUpload,
  loadEditableStudentDocument,
  loadFileLogDetails,
  mapStatusDbError,
  removeReplacedFile,
  removeStorageFileIfUnreferenced,
  revalidateDocumentPaths,
  STORAGE_BUCKET,
} from "./action-helpers";
import {
  buildSuggestedDownloadName,
  DOCUMENT_SIGNED_URL_TTL_SECONDS,
  finalizeUploadSchema,
  prepareUploadSchema,
  removeFileSchema,
  sanitizeOriginalFileName,
  signedAccessSchema,
  updateDocumentStatusSchema,
} from "./schemas";
import type {
  ChecklistTargetStatus,
  DocumentFileKind,
  DocumentMutationResult,
  FinalizeUploadResult,
  PrepareUploadResult,
  SignedAccessResult,
} from "./types";

export async function prepareDocumentUploadAction(input: {
  studentDocumentId: string;
  ext: "pdf" | "jpg" | "jpeg" | "png";
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  size: number;
  locale: AppLocale;
}): Promise<PrepareUploadResult> {
  const parsed = prepareUploadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudentDocument(
    session,
    parsed.data.studentDocumentId,
  );
  if (!access.ok) return { errorKey: access.errorKey };

  const storagePath = `${access.doc.student_id}/${access.doc.id}/${crypto.randomUUID()}.${parsed.data.ext}`;
  const { data, error } = await session.supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data?.signedUrl) return { errorKey: "storageError" };
  return { ok: true, signedUrl: data.signedUrl, storagePath: data.path };
}

export async function finalizeDocumentUploadAction(input: {
  studentDocumentId: string;
  kind: DocumentFileKind;
  originalName: string;
  storagePath: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  size: number;
  replaceFileId?: string;
  locale: AppLocale;
}): Promise<FinalizeUploadResult> {
  const parsed = finalizeUploadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudentDocument(session, parsed.data.studentDocumentId);
  if (!access.ok) return { errorKey: access.errorKey };
  if (!parsed.data.storagePath.startsWith(`${access.doc.student_id}/${access.doc.id}/`)) {
    return { errorKey: "invalidInput" };
  }

  const { data: inserted, error: insertErr } = await session.supabase
    .from("document_files")
    .insert({
      student_id: access.doc.student_id,
      student_document_id: access.doc.id,
      kind: parsed.data.kind,
      original_name: sanitizeOriginalFileName(parsed.data.originalName),
      storage_path: parsed.data.storagePath,
      mime_type: parsed.data.mimeType,
      size: parsed.data.size,
      uploaded_by: session.user.id,
    })
    .select("id")
    .single();

  if (insertErr || !inserted) {
    await session.supabase.storage
      .from(STORAGE_BUCKET)
      .remove([parsed.data.storagePath]);
    return { errorKey: "actionFailed" };
  }

  if (parsed.data.replaceFileId) {
    await removeReplacedFile(session, access.doc.id, parsed.data.replaceFileId);
  }
  await autoAdvanceStatusAfterUpload(session, access.doc, parsed.data.kind);
  revalidateDocumentPaths(access.doc.student_id);
  return { ok: true, fileId: inserted.id };
}

export async function removeDocumentFileAction(input: {
  fileId: string;
  locale: AppLocale;
}): Promise<DocumentMutationResult> {
  const parsed = removeFileSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { data: fileRow, error: fileErr } = await session.supabase
    .from("document_files")
    .select("id, student_document_id, student_id, storage_path")
    .eq("id", parsed.data.fileId)
    .maybeSingle();
  if (fileErr || !fileRow) return { errorKey: "notFound" };

  const access = await loadEditableStudentDocument(
    session,
    fileRow.student_document_id,
  );
  if (!access.ok) return { errorKey: access.errorKey };

  const { error: deleteErr } = await session.supabase
    .from("document_files")
    .delete()
    .eq("id", fileRow.id);
  if (deleteErr) return { errorKey: "actionFailed" };

  await removeStorageFileIfUnreferenced(session, fileRow.storage_path);
  revalidateDocumentPaths(fileRow.student_id);
  return { ok: true };
}

export async function updateDocumentStatusAction(input: {
  studentDocumentId: string;
  targetStatus: ChecklistTargetStatus;
  rejectionReason?: string;
  rejectionVisibleToStudent?: boolean;
  locale: AppLocale;
}): Promise<DocumentMutationResult> {
  const parsed = updateDocumentStatusSchema.safeParse(input);
  if (!parsed.success) {
    const isReason = parsed.error.issues.some(
      (issue) => issue.message === "rejectionReasonRequired",
    );
    return { errorKey: isReason ? "rejectionReasonRequired" : "invalidInput" };
  }

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudentDocument(
    session,
    parsed.data.studentDocumentId,
  );
  if (!access.ok) return { errorKey: access.errorKey };

  const isReject = parsed.data.targetStatus === "rejected";
  const reason = isReject ? (parsed.data.rejectionReason ?? "").trim() : null;
  const visibleToStudent = isReject ? (parsed.data.rejectionVisibleToStudent ?? false) : false;

  const { error } = await session.supabase
    .from("student_documents")
    .update({
      status: parsed.data.targetStatus,
      rejection_reason: reason,
      rejection_visible_to_student: visibleToStudent,
    })
    .eq("id", access.doc.id);

  if (error) return { errorKey: mapStatusDbError(error.message) };
  revalidateDocumentPaths(access.doc.student_id);
  return { ok: true };
}

export async function createDocumentFileSignedUrlAction(input: {
  fileId: string;
  mode: "preview" | "download";
  locale: AppLocale;
}): Promise<SignedAccessResult> {
  const parsed = signedAccessSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { data: fileRow, error: fileErr } = await session.supabase
    .from("document_files")
    .select("id, student_id, student_document_id, kind, original_name, storage_path, mime_type, size")
    .eq("id", parsed.data.fileId)
    .maybeSingle();
  if (fileErr || !fileRow) return { errorKey: "notFound" };

  const { documentCode, details } = await loadFileLogDetails(session, fileRow);
  const fileName = buildSuggestedDownloadName(
    documentCode,
    fileRow.kind,
    fileRow.mime_type,
    fileRow.original_name,
  );
  const { data: signedData, error: signErr } = await session.supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(
      fileRow.storage_path,
      DOCUMENT_SIGNED_URL_TTL_SECONDS,
      parsed.data.mode === "download" ? { download: fileName } : undefined,
    );
  if (signErr || !signedData?.signedUrl) return { errorKey: "storageError" };

  await session.supabase.rpc("log_activity", {
    p_action: parsed.data.mode === "preview" ? "file_view" : "file_download",
    p_entity: "document_files",
    p_entity_id: fileRow.id,
    p_student_id: fileRow.student_id,
    p_details: details,
  });

  return { ok: true, signedUrl: signedData.signedUrl, mimeType: fileRow.mime_type, fileName };
}
