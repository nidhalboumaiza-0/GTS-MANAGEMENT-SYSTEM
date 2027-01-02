import "server-only";
import { resolveDocumentDisplayName } from "@/features/documents";
import type { AppLocale } from "@/i18n/routing";
import type { StaffSession } from "@/lib/auth";
import type { ApplicationDocumentItem, ApplicationRequiredDocItem } from "./types";

const ACTION_ORDER: Record<ApplicationRequiredDocItem["status"], number> = {
  missing: 0,
  rejected: 1,
  to_translate: 2,
  received: 3,
  translated: 4,
  validated: 5,
};

interface StudentDocMeta {
  id: string;
  document_type_id: string;
  student_file_id: string | null;
  status: string;
  excluded_at: string | null;
}

interface EffReqRow {
  document_type_id: string;
  document_code: string;
  needs_translation: boolean;
  note: string | null;
  origin: string;
}

interface UniDocRow {
  university_id: string;
  level_id: string | null;
  document_type_id: string;
  needs_translation: boolean;
  note: string | null;
  sort_order: number;
}

export interface RequiredDocsAppRef {
  id: string;
  university_id: string;
  program_id: string | null;
}

export interface RequiredDocsInputs {
  supabase: StaffSession["supabase"];
  locale: AppLocale;
  appRows: RequiredDocsAppRef[];
  studentLevelId: string;
  studentStudyPath?: "university" | "training_center" | "both";
  univCountryById: Map<string, string>;
  progLevelById: Map<string, string | null>;
  countryCodeById: Map<string, string>;
  docTypeById: Map<string, { id: string; code: string; name: string }>;
  docsByApp: Map<string, ApplicationDocumentItem[]>;
  studentDocs: StudentDocMeta[];
  applicationFileId: string | null;
}

function buildBestStudentDocMap(studentDocs: StudentDocMeta[], applicationFileId: string | null) {
  const best = new Map<string, StudentDocMeta>();
  const rank = (d: StudentDocMeta) => (d.student_file_id === applicationFileId ? 0 : 1);
  for (const d of studentDocs) {
    if (d.excluded_at) continue;
    const prev = best.get(d.document_type_id);
    if (!prev || rank(d) < rank(prev)) {
      best.set(d.document_type_id, d);
    }
  }
  return best;
}

async function fetchEffectiveCache(
  supabase: StaffSession["supabase"],
  pairs: Array<{ countryId: string; levelId: string }>,
  studyPath: "university" | "training_center" | "both",
) {
  const seen = new Map<string, { countryId: string; levelId: string }>();
  for (const p of pairs) {
    if (p.countryId && p.levelId) seen.set(`${p.countryId}:${p.levelId}`, p);
  }
  const cache = new Map<string, EffReqRow[]>();
  await Promise.all(
    [...seen.entries()].map(async ([key, pair]) => {
      const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: EffReqRow[] | null }>;
      const { data } = await rpc("effective_requirements", {
        p_country_id: pair.countryId,
        p_level_id: pair.levelId,
        p_study_path: studyPath,
      });
      cache.set(key, data ?? []);
    }),
  );
  return cache;
}

function toDocStatus(raw: string | undefined): ApplicationRequiredDocItem["status"] {
  if (raw === "received" || raw === "to_translate" || raw === "translated" || raw === "validated" || raw === "rejected") {
    return raw;
  }
  return "missing";
}

function buildMergedEntry(
  entry: { documentTypeId: string; code: string; origin: ApplicationRequiredDocItem["origin"]; needsTranslation: boolean; note: string | null },
  params: { countryCode: string | null; locale: AppLocale; docTypeById: RequiredDocsInputs["docTypeById"]; bestStudentDoc: Map<string, StudentDocMeta>; sentByType: Map<string, string> },
): ApplicationRequiredDocItem {
  const dt = params.docTypeById.get(entry.documentTypeId);
  const sDoc = params.bestStudentDoc.get(entry.documentTypeId);
  const rawCode = entry.code || dt?.code || "";
  return {
    documentTypeId: entry.documentTypeId,
    documentCode: rawCode,
    documentName: resolveDocumentDisplayName(rawCode, dt?.name ?? rawCode, params.locale, params.countryCode),
    origin: entry.origin,
    status: toDocStatus(sDoc?.status),
    studentDocumentId: sDoc?.id ?? null,
    needsTranslation: entry.needsTranslation,
    sentOn: params.sentByType.get(entry.documentTypeId) ?? null,
    note: entry.note,
  };
}

function mergeOneAppDocs(params: {
  effRows: EffReqRow[];
  uniRows: UniDocRow[];
  levelId: string;
  countryCode: string | null;
  locale: AppLocale;
  docTypeById: RequiredDocsInputs["docTypeById"];
  bestStudentDoc: Map<string, StudentDocMeta>;
  sentByType: Map<string, string>;
}): ApplicationRequiredDocItem[] {
  const merged = new Map<string, ApplicationRequiredDocItem>();
  const upsert = (entry: { documentTypeId: string; code: string; origin: ApplicationRequiredDocItem["origin"]; needsTranslation: boolean; note: string | null }) => {
    const existing = merged.get(entry.documentTypeId);
    if (existing) {
      if (entry.note && !existing.note) existing.note = entry.note;
      if (entry.needsTranslation) existing.needsTranslation = true;
      return;
    }
    merged.set(entry.documentTypeId, buildMergedEntry(entry, params));
  };
  for (const r of params.effRows) {
    upsert({ documentTypeId: r.document_type_id, code: r.document_code, origin: r.origin === "base" ? "base" : "country_level", needsTranslation: r.needs_translation, note: r.note });
  }
  for (const u of params.uniRows) {
    if (u.level_id === null || u.level_id === params.levelId) {
      upsert({ documentTypeId: u.document_type_id, code: "", origin: "university", needsTranslation: u.needs_translation, note: u.note });
    }
  }
  return [...merged.values()].sort((a, b) => ACTION_ORDER[a.status] - ACTION_ORDER[b.status]);
}

export async function buildRequiredDocsByApp(
  inputs: RequiredDocsInputs,
): Promise<Map<string, ApplicationRequiredDocItem[]>> {
  const result = new Map<string, ApplicationRequiredDocItem[]>();
  if (inputs.appRows.length === 0) return result;

  const univIds = [...new Set(inputs.appRows.map((a) => a.university_id))];
  const appMeta = inputs.appRows.map((a) => {
    const countryId = inputs.univCountryById.get(a.university_id) ?? "";
    const levelId = (a.program_id ? inputs.progLevelById.get(a.program_id) : null) ?? inputs.studentLevelId;
    return { app: a, countryId, levelId };
  });

  const [effCache, uniDocsRes] = await Promise.all([
    fetchEffectiveCache(inputs.supabase, appMeta.map((m) => ({ countryId: m.countryId, levelId: m.levelId })), inputs.studentStudyPath ?? "university"),
    inputs.supabase
      .from("university_document_types")
      .select("university_id, level_id, document_type_id, needs_translation, note, sort_order")
      .in("university_id", univIds)
      .order("sort_order", { ascending: true }),
  ]);

  const uniDocsByUniv = new Map<string, UniDocRow[]>();
  for (const row of (uniDocsRes.data ?? []) as UniDocRow[]) {
    const list = uniDocsByUniv.get(row.university_id) ?? [];
    list.push(row);
    uniDocsByUniv.set(row.university_id, list);
  }

  const bestStudentDoc = buildBestStudentDocMap(inputs.studentDocs, inputs.applicationFileId);
  for (const m of appMeta) {
    const sentByType = new Map((inputs.docsByApp.get(m.app.id) ?? []).map((d) => [d.documentTypeId, d.sentOn]));
    result.set(
      m.app.id,
      mergeOneAppDocs({
        effRows: effCache.get(`${m.countryId}:${m.levelId}`) ?? [],
        uniRows: uniDocsByUniv.get(m.app.university_id) ?? [],
        levelId: m.levelId,
        countryCode: inputs.countryCodeById.get(m.countryId) ?? null,
        locale: inputs.locale,
        docTypeById: inputs.docTypeById,
        bestStudentDoc,
        sentByType,
      }),
    );
  }
  return result;
}
