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
  DocumentTypeOption,
  OnePerYearTypeOption,
  StudentFileKind,
} from "./types";

const uuidSchema = z.string().uuid();

interface RawStudentFileRow {
  id: string;
  kind: StudentFileKind;
  country_id: string | null;
}

async function fetchAllChecklistContext(
  supabase: StaffSession["supabase"],
  studentId: string,
) {
  return Promise.all([
    supabase.from("student_files").select("id, kind, country_id").eq("student_id", studentId),
    supabase
      .from("student_documents")
      .select(
        "id, student_id, student_file_id, document_type_id, year_label, is_required, needs_translation, status, rejection_reason, status_changed_at, note, origin, manual_override, excluded_at, excluded_by, excluded_reason",
      )
      .eq("student_id", studentId),
    supabase
      .from("document_files")
      .select(
        "id, student_document_id, student_id, kind, original_name, storage_path, mime_type, size, uploaded_by, uploaded_by_student_id, reused_from_file_id, created_at",
      )
      .eq("student_id", studentId)
      .order("created_at", { ascending: true }),
    supabase
      .from("document_types")
      .select("id, code, name_fr, name_en, name_ar, sort_order, one_per_year, is_sensitive, is_active")
      .order("sort_order", { ascending: true }),
    supabase.from("profiles").select("id, full_name"),
    supabase.from("countries").select("id, code"),
    supabase.from("students").select("country_id").eq("id", studentId).maybeSingle(),
  ]);
}

function groupDocsAndBuildChecklist(opts: {
  allDocs: RawDocRow[];
  studentFiles: RawStudentFileRow[];
  fileRows: RawFileRow[];
  docTypes: RawDocTypeRow[];
  profiles: Array<{ id: string; full_name: string }>;
  countryCodeById: Map<string, string>;
  studentCountryCode: string | null;
  col: "name_fr" | "name_en" | "name_ar";
  locale: AppLocale;
}) {
  const fileKindById = new Map(opts.studentFiles.map((f) => [f.id, f.kind]));
  const fileCountryCodeById = new Map(
    opts.studentFiles.map((f) => [f.id, (f.country_id ? opts.countryCodeById.get(f.country_id) : null) ?? opts.studentCountryCode]),
  );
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
    itemsByFileId[fileId] = assembleChecklistItems({
      docs: fileDocs,
      docTypes: opts.docTypes,
      filesByDoc,
      reuseByType,
      profileNames,
      col: opts.col,
      locale: opts.locale,
      countryCode: fileCountryCodeById.get(fileId) ?? opts.studentCountryCode,
    });
  }
  return itemsByFileId;
}

function toAllDocTypeOptions(docTypes: RawDocTypeRow[], col: "name_fr" | "name_en" | "name_ar"): DocumentTypeOption[] {
  return docTypes
    .filter((dt) => dt.is_active)
    .map((dt) => ({
      id: dt.id,
      code: dt.code,
      name: dt[col],
      onePerYear: Boolean(dt.one_per_year),
      isSensitive: Boolean(dt.is_sensitive),
    }));
}

function buildCountryCodeMap(
  countries: Array<{ id: string; code: string }> | null,
  studentCountryId: string | null | undefined,
) {
  const countryCodeById = new Map((countries ?? []).map((c) => [c.id, c.code]));
  const studentCountryCode = studentCountryId ? (countryCodeById.get(studentCountryId) ?? null) : null;
  return { countryCodeById, studentCountryCode };
}

function toOnePerYearOptions(docTypes: RawDocTypeRow[], col: "name_fr" | "name_en" | "name_ar"): OnePerYearTypeOption[] {
  return docTypes
    .filter((dt) => dt.is_active && dt.one_per_year)
    .map((dt) => ({ id: dt.id, code: dt.code, name: dt[col] }));
}

export async function getStudentChecklistsBundle(
  locale: AppLocale,
  studentId: string,
): Promise<{
  applicationFileId: string | null;
  applicationItems: ChecklistDocumentItem[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
  onePerYearTypes: OnePerYearTypeOption[];
  allDocumentTypes: DocumentTypeOption[];
  isAdmin: boolean;
}> {
  const empty = {
    applicationFileId: null,
    applicationItems: [],
    itemsByFileId: {},
    onePerYearTypes: [],
    allDocumentTypes: [],
    isAdmin: false,
  };
  const session = await requireUser({ locale });
  if (!uuidSchema.safeParse(studentId).success) return empty;

  const [filesMetaRes, docsRes, fileRowsRes, typesRes, profilesRes, countriesRes, studentRes] =
    await fetchAllChecklistContext(session.supabase, studentId);
  if (!docsRes.data) return empty;

  const { countryCodeById, studentCountryCode } = buildCountryCodeMap(countriesRes.data, studentRes.data?.country_id);
  const studentFiles = (filesMetaRes.data ?? []) as RawStudentFileRow[];
  const docTypes = (typesRes.data ?? []) as RawDocTypeRow[];
  const col = localeNameCol(locale);
  const itemsByFileId = groupDocsAndBuildChecklist({
    allDocs: docsRes.data as RawDocRow[],
    studentFiles,
    // uploaded_by_student_id was added in 20261230120000; regenerate database.types.ts once CLI auth allows it.
    fileRows: (fileRowsRes.data ?? []) as unknown as RawFileRow[],
    docTypes,
    profiles: profilesRes.data ?? [],
    countryCodeById,
    studentCountryCode,
    col,
    locale,
  });
  const applicationFileId = studentFiles.find((f) => f.kind === "application")?.id ?? null;

  return {
    applicationFileId,
    applicationItems: applicationFileId ? itemsByFileId[applicationFileId] ?? [] : [],
    itemsByFileId,
    onePerYearTypes: toOnePerYearOptions(docTypes, col),
    allDocumentTypes: toAllDocTypeOptions(docTypes, col),
    isAdmin: session.profile.role === "admin",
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
