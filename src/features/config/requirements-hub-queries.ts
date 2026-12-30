import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import type {
  HubDocTypeItem,
  HubScholarshipItem,
  HubScholarshipReqItem,
  HubVisaReqItem,
  HubVisaTypeItem,
  ListVerificationMeta,
  RawSourceDocLine,
  RequirementsHubData,
} from "./requirements-hub-types";

function parseRawDocs(raw: unknown): RawSourceDocLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry) => {
    if (typeof entry === "string") return { name: entry, details: null, appliesTo: null, translationRequired: false };
    const obj = (entry ?? {}) as Record<string, unknown>;
    return {
      name: String(obj.name ?? ""),
      details: typeof obj.details === "string" ? obj.details : null,
      appliesTo: typeof obj.applies_to === "string" ? obj.applies_to : null,
      translationRequired: Boolean(obj.translation_required),
    };
  });
}

function countBy<T>(rows: T[], keyFn: (r: T) => string | null): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = keyFn(r);
    if (k) map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
}

function groupBy<T>(rows: T[], keyFn: (r: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const k = keyFn(r);
    const list = map.get(k) ?? [];
    list.push(r);
    map.set(k, list);
  }
  return map;
}

function indexVerifications(
  rows: Array<{ list_kind: string; country_id: string | null; level_id: string | null; visa_type_id: string | null; scholarship_id: string | null; verified_at: string | null; verified_by: string | null; edited_by_human: boolean }>,
  profileNames: Map<string, string>,
) {
  let baseVerification: ListVerificationMeta | null = null;
  const cellVerifications: Record<string, ListVerificationMeta> = {};
  const visaVerifById = new Map<string, ListVerificationMeta>();
  const schVerifById = new Map<string, ListVerificationMeta>();
  for (const r of rows) {
    const meta: ListVerificationMeta = {
      listKind: r.list_kind as ListVerificationMeta["listKind"], countryId: r.country_id, levelId: r.level_id,
      visaTypeId: r.visa_type_id, scholarshipId: r.scholarship_id, verifiedAt: r.verified_at,
      verifiedByName: r.verified_by ? (profileNames.get(r.verified_by) ?? null) : null, editedByHuman: r.edited_by_human,
    };
    if (meta.listKind === "base") baseVerification = meta;
    if (meta.listKind === "country_level" && meta.countryId && meta.levelId) cellVerifications[`${meta.countryId}:${meta.levelId}`] = meta;
    if (meta.listKind === "visa" && meta.visaTypeId) visaVerifById.set(meta.visaTypeId, meta);
    if (meta.listKind === "scholarship" && meta.scholarshipId) schVerifById.set(meta.scholarshipId, meta);
  }
  return { baseVerification, cellVerifications, visaVerifById, schVerifById };
}

function parseUrls(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((u): u is string => typeof u === "string") : [];
}

function buildVisaTypes(
  rawTypes: Array<{ id: string; country_id: string; visa_type: string; visa_name: string | null; docs_source_visa_type_id: string | null; visa_fee: string | null; other_fees: string | null; processing_time: string | null; financial_requirement: string | null; where_to_apply: string | null; how_to_apply: string | null; after_arrival: string | null; notes: string | null; source: string | null; source_urls: unknown; raw_required_documents: unknown }>,
  rawReqs: Array<{ id: string; visa_type_id: string; document_type_id: string; needs_translation: boolean; legalisation_or_apostille: boolean | null; applies_to: string | null; applies_to_levels: string[] | null; source_label: string | null; notes: string | null; sort_order: number }>,
  openCounts: Map<string, number>,
  verifById: Map<string, ListVerificationMeta>,
): HubVisaTypeItem[] {
  const reqGroups = groupBy<HubVisaReqItem>(
    rawReqs.map((r) => ({ id: r.id, visaTypeId: r.visa_type_id, documentTypeId: r.document_type_id, needsTranslation: r.needs_translation, legalisationOrApostille: r.legalisation_or_apostille, appliesTo: r.applies_to ?? "all", appliesToLevels: r.applies_to_levels, sourceLabel: r.source_label, notes: r.notes, sortOrder: r.sort_order })),
    (r) => r.visaTypeId,
  );
  const deps = new Map<string, string[]>();
  for (const vt of rawTypes) {
    if (!vt.docs_source_visa_type_id) continue;
    deps.set(vt.docs_source_visa_type_id, [...(deps.get(vt.docs_source_visa_type_id) ?? []), vt.visa_name || vt.visa_type]);
  }
  return rawTypes.map((vt) => ({
    id: vt.id, countryId: vt.country_id, visaType: vt.visa_type, visaName: vt.visa_name,
    docsSourceVisaTypeId: vt.docs_source_visa_type_id, dependentVisaNames: deps.get(vt.id) ?? [],
    visaFee: vt.visa_fee, otherFees: vt.other_fees, processingTime: vt.processing_time,
    financialRequirement: vt.financial_requirement, whereToApply: vt.where_to_apply, howToApply: vt.how_to_apply,
    afterArrival: vt.after_arrival, notes: vt.notes, source: vt.source, sourceUrls: parseUrls(vt.source_urls),
    rawRequiredDocuments: parseRawDocs(vt.raw_required_documents),
    openFilesCount: openCounts.get(vt.id) ?? 0, verification: verifById.get(vt.id) ?? null, requirements: reqGroups.get(vt.id) ?? [],
  }));
}

function buildScholarships(
  rawSch: Array<{ id: string; name: string; country_id: string | null; country_label: string | null; is_active: boolean; raw_required_documents: unknown }>,
  rawReqs: Array<{ id: string; scholarship_id: string; document_type_id: string; needs_translation: boolean; legalisation_or_apostille: boolean | null; notes: string | null; sort_order: number }>,
  openCounts: Map<string, number>,
  verifById: Map<string, ListVerificationMeta>,
): HubScholarshipItem[] {
  const reqGroups = groupBy<HubScholarshipReqItem>(
    rawReqs.map((r) => ({ id: r.id, scholarshipId: r.scholarship_id, documentTypeId: r.document_type_id, needsTranslation: r.needs_translation, legalisationOrApostille: r.legalisation_or_apostille, notes: r.notes, sortOrder: r.sort_order })),
    (r) => r.scholarshipId,
  );
  return rawSch.map((s) => ({
    id: s.id, name: s.name, countryId: s.country_id, countryLabel: s.country_label, isActive: s.is_active,
    rawRequiredDocuments: parseRawDocs(s.raw_required_documents),
    openFilesCount: openCounts.get(s.id) ?? 0, verification: verifById.get(s.id) ?? null, requirements: reqGroups.get(s.id) ?? [],
  }));
}

async function fetchCoreHubTables(sb: Awaited<ReturnType<typeof requireAdmin>>["supabase"]) {
  const [countriesRes, levelsRes, docTypesRes, baseReqsRes, reqsRes, verifsRes, profilesRes, openStuRes] = await Promise.all([
    sb.from("countries").select("id, code, name_fr, name_en, name_ar, is_active, sort_order").order("sort_order").order("name_en"),
    sb.from("levels").select("id, code, name_fr, name_en, name_ar, is_active, sort_order").order("sort_order").order("name_en"),
    sb.from("document_types").select("id, code, name_fr, name_en, name_ar, is_active, sort_order, one_per_year, is_sensitive").order("sort_order").order("name_en"),
    sb.from("base_requirements").select("id, document_type_id, level_id, needs_translation, note, sort_order").order("sort_order"),
    sb.from("requirements").select("id, country_id, level_id, document_type_id, needs_translation, note, sort_order").order("sort_order"),
    sb.from("requirement_list_verifications").select("list_kind, country_id, level_id, visa_type_id, scholarship_id, verified_at, verified_by, edited_by_human"),
    sb.from("profiles").select("id, full_name"),
    sb.from("students").select("country_id, level_id").eq("status", "open"),
  ]);
  return {
    countries: countriesRes.data ?? [], levels: levelsRes.data ?? [], docTypes: docTypesRes.data ?? [],
    baseReqs: baseReqsRes.data ?? [], reqs: reqsRes.data ?? [], verifs: verifsRes.data ?? [],
    profiles: profilesRes.data ?? [], openStu: openStuRes.data ?? [],
  };
}

async function fetchSecondaryHubTables(sb: Awaited<ReturnType<typeof requireAdmin>>["supabase"]) {
  const [visaTypesRes, visaReqsRes, schRes, schReqsRes, openFilesRes, stuDocsRes, appDocsRes, uniDocsRes] = await Promise.all([
    sb.from("visa_types").select("id, country_id, visa_type, visa_name, docs_source_visa_type_id, visa_fee, other_fees, processing_time, financial_requirement, where_to_apply, how_to_apply, after_arrival, notes, source, source_urls, raw_required_documents").order("visa_type"),
    sb.from("visa_requirements").select("id, visa_type_id, document_type_id, needs_translation, legalisation_or_apostille, applies_to, applies_to_levels, source_label, notes, sort_order").order("sort_order"),
    sb.from("scholarships").select("id, name, country_id, country_label, is_active, raw_required_documents").order("name"),
    sb.from("scholarship_requirements").select("id, scholarship_id, document_type_id, needs_translation, legalisation_or_apostille, notes, sort_order").order("sort_order"),
    sb.from("student_files").select("kind, visa_type_id, scholarship_id").eq("status", "open").in("kind", ["visa", "scholarship"]),
    sb.from("student_documents").select("document_type_id"),
    sb.from("application_documents").select("document_type_id"),
    sb.from("university_document_types").select("document_type_id"),
  ]);
  return {
    visaTypes: visaTypesRes.data ?? [], visaReqs: visaReqsRes.data ?? [], sch: schRes.data ?? [],
    schReqs: schReqsRes.data ?? [], openFiles: openFilesRes.data ?? [], stuDocs: stuDocsRes.data ?? [],
    appDocs: appDocsRes.data ?? [], uniDocs: uniDocsRes.data ?? [],
  };
}

async function fetchAllHubTables(sb: Awaited<ReturnType<typeof requireAdmin>>["supabase"]) {
  const [core, sec] = await Promise.all([fetchCoreHubTables(sb), fetchSecondaryHubTables(sb)]);
  return { ...core, ...sec };
}

function buildDocTypes(raw: Awaited<ReturnType<typeof fetchAllHubTables>>): HubDocTypeItem[] {
  const listUsage = countBy([...raw.baseReqs, ...raw.reqs, ...raw.visaReqs, ...raw.schReqs, ...raw.uniDocs], (r) => r.document_type_id);
  const stuUsage = countBy([...raw.stuDocs, ...raw.appDocs], (r) => r.document_type_id);
  return raw.docTypes.map((d) => ({
    id: d.id, code: d.code, nameFr: d.name_fr, nameEn: d.name_en, nameAr: d.name_ar, isActive: d.is_active,
    sortOrder: d.sort_order, onePerYear: d.one_per_year, isSensitive: d.is_sensitive,
    listUsageCount: listUsage.get(d.id) ?? 0, studentUsageCount: stuUsage.get(d.id) ?? 0,
  }));
}

export async function getRequirementsHubData(locale: AppLocale): Promise<RequirementsHubData> {
  const session = await requireAdmin({ locale });
  const raw = await fetchAllHubTables(session.supabase);
  const verif = indexVerifications(raw.verifs, new Map(raw.profiles.map((p) => [p.id, p.full_name])));
  const openCountsByPair: Record<string, number> = {};
  for (const s of raw.openStu) {
    const k = `${s.country_id}:${s.level_id}`;
    openCountsByPair[k] = (openCountsByPair[k] ?? 0) + 1;
  }
  const visaOpen = countBy(raw.openFiles.filter((f) => f.kind === "visa"), (f) => f.visa_type_id);
  const schOpen = countBy(raw.openFiles.filter((f) => f.kind === "scholarship"), (f) => f.scholarship_id);
  return {
    countries: raw.countries.map((c) => ({ id: c.id, code: c.code, nameFr: c.name_fr, nameEn: c.name_en, nameAr: c.name_ar, isActive: c.is_active, sortOrder: c.sort_order })),
    levels: raw.levels.map((l) => ({ id: l.id, code: l.code, nameFr: l.name_fr, nameEn: l.name_en, nameAr: l.name_ar, isActive: l.is_active, sortOrder: l.sort_order })),
    documentTypes: buildDocTypes(raw),
    baseRequirements: raw.baseReqs.map((b) => ({ id: b.id, documentTypeId: b.document_type_id, levelId: b.level_id, needsTranslation: b.needs_translation, note: b.note, sortOrder: b.sort_order })),
    baseVerification: verif.baseVerification,
    requirements: raw.reqs.map((r) => ({ id: r.id, countryId: r.country_id, levelId: r.level_id, documentTypeId: r.document_type_id, needsTranslation: r.needs_translation, note: r.note, sortOrder: r.sort_order })),
    cellVerifications: verif.cellVerifications,
    openCountsByPair,
    visaTypes: buildVisaTypes(raw.visaTypes, raw.visaReqs, visaOpen, verif.visaVerifById),
    scholarships: buildScholarships(raw.sch, raw.schReqs, schOpen, verif.schVerifById),
  };
}
