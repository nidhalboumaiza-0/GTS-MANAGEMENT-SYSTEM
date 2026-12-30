import type { AppLocale } from "@/i18n/routing";
import { resolveDocumentDisplayName } from "./platform-doc-label";
import type {
  ChecklistDocumentItem,
  DocumentChecklistStatus,
  DocumentFileItem,
  DocumentOrigin,
  DocumentReuseSource,
  StudentFileKind,
} from "./types";

export interface RawDocRow {
  id: string;
  student_id: string;
  student_file_id: string;
  document_type_id: string;
  year_label: string | null;
  is_required: boolean;
  needs_translation: boolean;
  status: DocumentChecklistStatus;
  rejection_reason: string | null;
  status_changed_at: string;
  note: string | null;
  origin?: string | null;
  manual_override?: boolean | null;
  excluded_at?: string | null;
  excluded_by?: string | null;
  excluded_reason?: string | null;
}

export interface RawFileRow {
  id: string;
  student_document_id: string;
  student_id: string;
  kind: "original" | "translation";
  original_name: string | null;
  storage_path: string;
  mime_type: string;
  size: number;
  uploaded_by: string | null;
  uploaded_by_student_id?: string | null;
  reused_from_file_id: string | null;
  created_at: string;
}

export interface RawDocTypeRow {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  sort_order: number;
  one_per_year: boolean;
  is_sensitive: boolean;
  is_active: boolean;
}

export function localeNameCol(locale: AppLocale) {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

export function groupFilesByDocument(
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
      uploadedByName: f.uploaded_by ? (profileNames.get(f.uploaded_by) ?? "") : "",
      uploadedByStudent: Boolean(f.uploaded_by_student_id),
      reusedFromFileId: f.reused_from_file_id,
      createdAt: f.created_at,
    };
    const list = byDoc.get(f.student_document_id) ?? [];
    list.push(item);
    byDoc.set(f.student_document_id, list);
  }
  return byDoc;
}

export function buildReuseCandidatesByType(
  allDocs: RawDocRow[],
  filesByDoc: Map<string, DocumentFileItem[]>,
  fileKindById: Map<string, StudentFileKind>,
): Map<string, DocumentReuseSource[]> {
  const byType = new Map<string, DocumentReuseSource[]>();
  for (const d of allDocs) {
    const docFiles = filesByDoc.get(d.id) ?? [];
    if (docFiles.length === 0) continue;
    const candidate: DocumentReuseSource = {
      sourceDocumentId: d.id,
      sourceFileId: d.student_file_id,
      sourceFileKind: fileKindById.get(d.student_file_id) ?? "application",
      fileCount: docFiles.length,
    };
    const arr = byType.get(d.document_type_id) ?? [];
    arr.push(candidate);
    byType.set(d.document_type_id, arr);
  }
  return byType;
}

function findReusableSource(
  docFiles: DocumentFileItem[],
  candidates: DocumentReuseSource[],
  d: RawDocRow,
): DocumentReuseSource | null {
  if (docFiles.length > 0) return null;
  return candidates.find((c) => c.sourceFileId !== d.student_file_id && c.sourceDocumentId !== d.id) ?? null;
}

function extractOverrideFields(d: RawDocRow, profileNames: Map<string, string>) {
  return {
    origin: (d.origin ?? "country_level") as DocumentOrigin,
    manualOverride: Boolean(d.manual_override),
    excludedAt: d.excluded_at ?? null,
    excludedById: d.excluded_by ?? null,
    excludedByName: d.excluded_by ? (profileNames.get(d.excluded_by) ?? null) : null,
    excludedReason: d.excluded_reason ?? null,
  };
}

function buildSingleChecklistItem(
  d: RawDocRow,
  dt: RawDocTypeRow | undefined,
  filesByDoc: Map<string, DocumentFileItem[]>,
  reuseByType: Map<string, DocumentReuseSource[]>,
  profileNames: Map<string, string>,
  col: "name_fr" | "name_en" | "name_ar",
  locale: AppLocale,
  countryCode?: string | null,
): { sortOrder: number; yearLabel: string; item: ChecklistDocumentItem } {
  const docFiles = filesByDoc.get(d.id) ?? [];
  const reusableFrom = findReusableSource(docFiles, reuseByType.get(d.document_type_id) ?? [], d);
  const code = dt?.code ?? "";
  return {
    sortOrder: dt?.sort_order ?? 0,
    yearLabel: d.year_label ?? "",
    item: {
      id: d.id,
      studentId: d.student_id,
      studentFileId: d.student_file_id,
      documentTypeId: d.document_type_id,
      documentCode: code,
      documentName: resolveDocumentDisplayName(code, dt?.[col] ?? "", locale, countryCode),
      yearLabel: d.year_label,
      onePerYear: Boolean(dt?.one_per_year),
      isSensitive: Boolean(dt?.is_sensitive),
      isRequired: d.is_required,
      needsTranslation: d.needs_translation,
      status: d.status,
      rejectionReason: d.rejection_reason,
      statusChangedAt: d.status_changed_at,
      note: d.note,
      ...extractOverrideFields(d, profileNames),
      files: docFiles,
      reusableFrom,
    },
  };
}

export function assembleChecklistItems(opts: {
  docs: RawDocRow[];
  docTypes: RawDocTypeRow[];
  filesByDoc: Map<string, DocumentFileItem[]>;
  reuseByType: Map<string, DocumentReuseSource[]>;
  profileNames: Map<string, string>;
  col: "name_fr" | "name_en" | "name_ar";
  locale: AppLocale;
  countryCode?: string | null;
}): ChecklistDocumentItem[] {
  const typeMap = new Map(opts.docTypes.map((dt) => [dt.id, dt]));
  return opts.docs
    .map((d) =>
      buildSingleChecklistItem(
        d,
        typeMap.get(d.document_type_id),
        opts.filesByDoc,
        opts.reuseByType,
        opts.profileNames,
        opts.col,
        opts.locale,
        opts.countryCode,
      ),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || a.yearLabel.localeCompare(b.yearLabel))
    .map((entry) => entry.item);
}
