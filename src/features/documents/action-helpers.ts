import "server-only";
import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";
import type { StaffSession } from "@/lib/auth";
import type {
  DocumentActionErrorKey,
  DocumentChecklistStatus,
  DocumentFileKind,
} from "./types";

export const STORAGE_BUCKET = "student-files";

export function revalidateDocumentPaths(studentId?: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/students`);
    revalidatePath(`/${loc}/staff`);
    if (studentId) {
      revalidatePath(`/${loc}/students/${studentId}`);
    }
  }
}

export async function loadEditableStudentDocument(
  session: StaffSession,
  studentDocumentId: string,
): Promise<
  | {
      ok: true;
      doc: {
        id: string;
        student_id: string;
        status: DocumentChecklistStatus;
        needs_translation: boolean;
      };
    }
  | { ok: false; errorKey: "notFound" | "forbiddenEdit" }
> {
  const { data: doc, error: docErr } = await session.supabase
    .from("student_documents")
    .select("id, student_id, status, needs_translation")
    .eq("id", studentDocumentId)
    .maybeSingle();

  if (docErr || !doc) return { ok: false, errorKey: "notFound" };

  const { data: student, error: stuErr } = await session.supabase
    .from("students")
    .select("id, assigned_to, status")
    .eq("id", doc.student_id)
    .maybeSingle();

  if (stuErr || !student) return { ok: false, errorKey: "notFound" };

  const isAdmin = session.profile.role === "admin";
  const isOwner = student.assigned_to === session.user.id;
  if (!isAdmin && (!isOwner || student.status === "archived")) {
    return { ok: false, errorKey: "forbiddenEdit" };
  }

  return { ok: true, doc };
}

export async function autoAdvanceStatusAfterUpload(
  session: StaffSession,
  doc: { id: string; status: DocumentChecklistStatus },
  kind: DocumentFileKind,
): Promise<void> {
  let nextStatus: DocumentChecklistStatus | null = null;
  if (
    kind === "original" &&
    (doc.status === "missing" || doc.status === "rejected")
  ) {
    nextStatus = "received";
  } else if (kind === "translation" && doc.status === "to_translate") {
    nextStatus = "translated";
  }
  if (!nextStatus) return;

  await session.supabase
    .from("student_documents")
    .update({ status: nextStatus, rejection_reason: null })
    .eq("id", doc.id);
}

export async function removeStorageFileIfUnreferenced(
  session: StaffSession,
  storagePath: string,
): Promise<void> {
  const { count } = await session.supabase
    .from("document_files")
    .select("id", { count: "exact", head: true })
    .eq("storage_path", storagePath);
  if ((count ?? 0) === 0) {
    await session.supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
  }
}

export async function removeReplacedFile(
  session: StaffSession,
  docId: string,
  replaceFileId: string,
): Promise<void> {
  const { data: oldRow } = await session.supabase
    .from("document_files")
    .select("id, storage_path, student_document_id")
    .eq("id", replaceFileId)
    .maybeSingle();

  if (!oldRow || oldRow.student_document_id !== docId) return;

  const { error: delErr } = await session.supabase
    .from("document_files")
    .delete()
    .eq("id", oldRow.id);
  if (delErr) return;

  await removeStorageFileIfUnreferenced(session, oldRow.storage_path);
}

function buildFileDetailsPayload(opts: {
  fileRow: {
    student_id: string;
    student_document_id: string;
    kind: DocumentFileKind;
    mime_type: string;
    size: number;
  };
  studentName?: string;
  documentTypeId?: string;
  docType: { code: string; name_fr: string; name_en: string; name_ar: string } | null;
}) {
  return {
    student_id: opts.fileRow.student_id,
    student_name: opts.studentName,
    student_document_id: opts.fileRow.student_document_id,
    document_type_id: opts.documentTypeId,
    document_code: opts.docType?.code,
    document_name_fr: opts.docType?.name_fr,
    document_name_en: opts.docType?.name_en,
    document_name_ar: opts.docType?.name_ar,
    kind: opts.fileRow.kind,
    mime_type: opts.fileRow.mime_type,
    size: opts.fileRow.size,
  };
}

export async function loadFileLogDetails(
  session: StaffSession,
  fileRow: {
    id: string;
    student_id: string;
    student_document_id: string;
    kind: DocumentFileKind;
    mime_type: string;
    size: number;
  },
) {
  const [{ data: student }, { data: studentDoc }] = await Promise.all([
    session.supabase
      .from("students")
      .select("first_name, last_name")
      .eq("id", fileRow.student_id)
      .maybeSingle(),
    session.supabase
      .from("student_documents")
      .select("document_type_id")
      .eq("id", fileRow.student_document_id)
      .maybeSingle(),
  ]);

  const { data: docType } = studentDoc
    ? await session.supabase
        .from("document_types")
        .select("code, name_fr, name_en, name_ar")
        .eq("id", studentDoc.document_type_id)
        .maybeSingle()
    : { data: null };

  const studentName = student
    ? `${student.first_name} ${student.last_name}`.trim()
    : undefined;

  return {
    documentCode: docType?.code ?? "document",
    details: buildFileDetailsPayload({
      fileRow,
      studentName,
      documentTypeId: studentDoc?.document_type_id,
      docType,
    }),
  };
}

export function mapStatusDbError(message: string): DocumentActionErrorKey {
  const lower = message.toLowerCase();
  if (lower.includes("without a translation file")) {
    return "missingTranslationFile";
  }
  if (lower.includes("without at least one original file")) {
    return "missingOriginalFile";
  }
  if (lower.includes("forbidden document status transition")) {
    return "invalidTransition";
  }
  if (lower.includes("rejected_requires_reason")) {
    return "rejectionReasonRequired";
  }
  return "actionFailed";
}
