import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import type {
  ChecklistDocumentItem,
  DocumentChecklistStatus,
  DocumentFileItem,
} from "./types";

const uuidSchema = z.string().uuid();

function localeNameCol(locale: AppLocale) {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

interface RawDocRow {
  id: string;
  student_id: string;
  document_type_id: string;
  is_required: boolean;
  needs_translation: boolean;
  status: DocumentChecklistStatus;
  rejection_reason: string | null;
  status_changed_at: string;
  note: string | null;
}

interface RawFileRow {
  id: string;
  student_document_id: string;
  student_id: string;
  kind: "original" | "translation";
  original_name: string | null;
  storage_path: string;
  mime_type: string;
  size: number;
  uploaded_by: string;
  created_at: string;
}

interface RawDocTypeRow {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  sort_order: number;
}

function groupFilesByDocument(
  files: RawFileRow[],
  profileNames: Map<string, string>,
): Map<string, DocumentFileItem[]> {
  const byDoc = new Map<string, DocumentFileItem[]>();
  for (const f of files) {
    const item: DocumentFileItem = {
      id: f.id,
      studentDocumentId: f.student_document_id,
      studentId: f.student_id,
      kind: f.kind,
      originalName: f.original_name,
      storagePath: f.storage_path,
      mimeType: f.mime_type,
      size: f.size,
      uploadedById: f.uploaded_by,
      uploadedByName: profileNames.get(f.uploaded_by) ?? "",
      createdAt: f.created_at,
    };
    const list = byDoc.get(f.student_document_id) ?? [];
    list.push(item);
    byDoc.set(f.student_document_id, list);
  }
  return byDoc;
}

function assembleChecklistItems(
  docs: RawDocRow[],
  docTypes: RawDocTypeRow[],
  filesByDoc: Map<string, DocumentFileItem[]>,
  col: "name_fr" | "name_en" | "name_ar",
): ChecklistDocumentItem[] {
  const typeMap = new Map(docTypes.map((dt) => [dt.id, dt]));
  return docs
    .map((d) => {
      const dt = typeMap.get(d.document_type_id);
      return {
        sortOrder: dt?.sort_order ?? 0,
        item: {
          id: d.id,
          studentId: d.student_id,
          studentFileId: null,
          documentTypeId: d.document_type_id,
          documentCode: dt?.code ?? "",
          documentName: dt?.[col] ?? "",
          isRequired: d.is_required,
          needsTranslation: d.needs_translation,
          status: d.status,
          rejectionReason: d.rejection_reason,
          statusChangedAt: d.status_changed_at,
          note: d.note,
          files: filesByDoc.get(d.id) ?? [],
        } satisfies ChecklistDocumentItem,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((entry) => entry.item);
}

async function fetchChecklistRows(
  supabase: StaffSession["supabase"],
  studentId: string,
) {
  return Promise.all([
    supabase
      .from("student_documents")
      .select(
        "id, student_id, document_type_id, is_required, needs_translation, status, rejection_reason, status_changed_at, note",
      )
      .eq("student_id", studentId),
    supabase
      .from("document_files")
      .select(
        "id, student_document_id, student_id, kind, original_name, storage_path, mime_type, size, uploaded_by, created_at",
      )
      .eq("student_id", studentId)
      .order("created_at", { ascending: true }),
    supabase
      .from("document_types")
      .select("id, code, name_fr, name_en, name_ar, sort_order")
      .order("sort_order", { ascending: true }),
    supabase.from("profiles").select("id, full_name"),
  ]);
}

export async function getStudentChecklist(
  locale: AppLocale,
  studentId: string,
): Promise<ChecklistDocumentItem[]> {
  const session = await requireUser({ locale });
  if (!uuidSchema.safeParse(studentId).success) return [];

  const [docsRes, filesRes, typesRes, profilesRes] = await fetchChecklistRows(
    session.supabase,
    studentId,
  );
  if (docsRes.error || !docsRes.data) return [];

  const profileNames = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name]),
  );
  const filesByDoc = groupFilesByDocument(
    (filesRes.data ?? []) as RawFileRow[],
    profileNames,
  );
  return assembleChecklistItems(
    docsRes.data as RawDocRow[],
    (typesRes.data ?? []) as RawDocTypeRow[],
    filesByDoc,
    localeNameCol(locale),
  );
}
