import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import {
  assembleChecklistItems,
  buildReuseCandidatesByType,
  groupFilesByDocument,
  localeNameCol,
  type RawDocRow,
  type RawDocTypeRow,
  type RawFileRow,
} from "./queries-helpers";
import type {
  ChecklistDocumentItem,
  OnePerYearTypeOption,
  StudentFileKind,
} from "./types";

const uuidSchema = z.string().uuid();

interface RawStudentFileRow {
  id: string;
  kind: StudentFileKind;
}

async function fetchAllChecklistContext(
  supabase: StaffSession["supabase"],
  studentId: string,
) {
  return Promise.all([
    supabase.from("student_files").select("id, kind").eq("student_id", studentId),
    supabase
      .from("student_documents")
      .select(
        "id, student_id, student_file_id, document_type_id, year_label, is_required, needs_translation, status, rejection_reason, status_changed_at, note",
      )
      .eq("student_id", studentId),
    supabase
      .from("document_files")
      .select(
        "id, student_document_id, student_id, kind, original_name, storage_path, mime_type, size, uploaded_by, reused_from_file_id, created_at",
      )
      .eq("student_id", studentId)
      .order("created_at", { ascending: true }),
    supabase
      .from("document_types")
      .select("id, code, name_fr, name_en, name_ar, sort_order, one_per_year, is_sensitive, is_active")
      .order("sort_order", { ascending: true }),
    supabase.from("profiles").select("id, full_name"),
  ]);
}

function groupDocsAndBuildChecklist(opts: {
  allDocs: RawDocRow[];
  studentFiles: RawStudentFileRow[];
  fileRows: RawFileRow[];
  docTypes: RawDocTypeRow[];
  profiles: Array<{ id: string; full_name: string }>;
  col: "name_fr" | "name_en" | "name_ar";
}) {
  const fileKindById = new Map(opts.studentFiles.map((f) => [f.id, f.kind]));
  const profileNames = new Map(opts.profiles.map((p) => [p.id, p.full_name]));
  const filesByDoc = groupFilesByDocument(opts.fileRows, profileNames);
  const reuseByType = buildReuseCandidatesByType(opts.allDocs, filesByDoc, fileKindById);

  const docsByFile = new Map<string, RawDocRow[]>();
  for (const d of opts.allDocs) {
    const arr = docsByFile.get(d.student_file_id) ?? [];
    arr.push(d);
    docsByFile.set(d.student_file_id, arr);
  }

  const itemsByFileId: Record<string, ChecklistDocumentItem[]> = {};
  for (const [fileId, fileDocs] of docsByFile.entries()) {
    itemsByFileId[fileId] = assembleChecklistItems({ docs: fileDocs, docTypes: opts.docTypes, filesByDoc, reuseByType, col: opts.col });
  }
  return itemsByFileId;
}

export async function getStudentChecklistsBundle(
  locale: AppLocale,
  studentId: string,
): Promise<{
  applicationFileId: string | null;
  applicationItems: ChecklistDocumentItem[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
  onePerYearTypes: OnePerYearTypeOption[];
}> {
  const empty = { applicationFileId: null, applicationItems: [], itemsByFileId: {}, onePerYearTypes: [] };
  const session = await requireUser({ locale });
  if (!uuidSchema.safeParse(studentId).success) return empty;

  const [filesMetaRes, docsRes, fileRowsRes, typesRes, profilesRes] =
    await fetchAllChecklistContext(session.supabase, studentId);
  if (docsRes.error || !docsRes.data) return empty;

  const studentFiles = (filesMetaRes.data ?? []) as RawStudentFileRow[];
  const applicationFileId = studentFiles.find((f) => f.kind === "application")?.id ?? null;
  const docTypes = (typesRes.data ?? []) as RawDocTypeRow[];
  const col = localeNameCol(locale);
  const itemsByFileId = groupDocsAndBuildChecklist({
    allDocs: docsRes.data as RawDocRow[],
    studentFiles,
    fileRows: (fileRowsRes.data ?? []) as RawFileRow[],
    docTypes,
    profiles: profilesRes.data ?? [],
    col,
  });

  const onePerYearTypes: OnePerYearTypeOption[] = docTypes
    .filter((dt) => dt.is_active && dt.one_per_year)
    .map((dt) => ({ id: dt.id, code: dt.code, name: dt[col] }));

  return {
    applicationFileId,
    applicationItems: applicationFileId ? itemsByFileId[applicationFileId] ?? [] : [],
    itemsByFileId,
    onePerYearTypes,
  };
}

export async function getStudentChecklist(
  locale: AppLocale,
  studentId: string,
  studentFileId?: string,
): Promise<ChecklistDocumentItem[]> {
  const bundle = await getStudentChecklistsBundle(locale, studentId);
  if (studentFileId) return bundle.itemsByFileId[studentFileId] ?? [];
  return bundle.applicationItems;
}
