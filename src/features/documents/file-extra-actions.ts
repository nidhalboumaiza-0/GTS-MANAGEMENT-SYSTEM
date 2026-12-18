"use server";

import type { AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { loadEditableStudentDocument, revalidateDocumentPaths } from "./action-helpers";
import { addYearlyDocumentSchema, reuseDocumentFilesSchema } from "./schemas";
import type { DocumentMutationResult } from "./types";

export async function reuseDocumentFilesAction(input: {
  targetStudentDocumentId: string;
  sourceStudentDocumentId: string;
  locale: AppLocale;
}): Promise<DocumentMutationResult> {
  const parsed = reuseDocumentFilesSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudentDocument(
    session,
    parsed.data.targetStudentDocumentId,
  );
  if (!access.ok) return { errorKey: access.errorKey };

  const { error } = await session.supabase.rpc("reuse_student_document_files", {
    p_target_student_document_id: parsed.data.targetStudentDocumentId,
    p_source_student_document_id: parsed.data.sourceStudentDocumentId,
  });

  if (error) return { errorKey: "actionFailed" };
  revalidateDocumentPaths(access.doc.student_id);
  return { ok: true };
}

export async function addYearlyDocumentAction(input: {
  studentFileId: string;
  documentTypeId: string;
  yearLabel: string;
  locale: AppLocale;
}): Promise<DocumentMutationResult & { documentId?: string }> {
  const parsed = addYearlyDocumentSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { data: fileRow } = await session.supabase
    .from("student_files")
    .select("id, student_id")
    .eq("id", parsed.data.studentFileId)
    .maybeSingle();

  if (!fileRow) return { errorKey: "notFound" };

  const { data: docId, error } = await session.supabase.rpc("add_yearly_student_document", {
    p_student_file_id: parsed.data.studentFileId,
    p_document_type_id: parsed.data.documentTypeId,
    p_year_label: parsed.data.yearLabel,
  });

  if (error || !docId) return { errorKey: "actionFailed" };
  revalidateDocumentPaths(fileRow.student_id);
  return { ok: true, documentId: docId };
}
