import { resolveDocumentDisplayName, type StudentFileKind, type StudentFileStatus } from "@/features/documents";
import type { AppLocale } from "@/i18n/routing";
import type {
  RawDocumentSpec,
  RequirementDocSummary,
  ScholarshipCatalogItem,
  StudentFileRecord,
  VisaGuideItem,
  VisaTypeOption,
} from "./types";

export function localeNameCol(locale: AppLocale) {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

export function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

export function parseRawDocSpecs(raw: unknown): RawDocumentSpec[] {
  if (!Array.isArray(raw)) return [];
  const out: RawDocumentSpec[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.name !== "string" || !obj.name.trim()) continue;
    out.push({
      name: obj.name.trim(),
      appliesTo: typeof obj.applies_to === "string" ? obj.applies_to : null,
      details: typeof obj.details === "string" ? obj.details : null,
      legalisationOrApostille:
        typeof obj.legalisation_or_apostille === "boolean" ? obj.legalisation_or_apostille : null,
      translationRequired:
        typeof obj.translation_required === "boolean" ? obj.translation_required : null,
    });
  }
  return out;
}

export interface RawRefCountry { id: string; code: string; name_fr: string; name_en: string; name_ar: string }
export interface RawRefDocType { id: string; code: string; name_fr: string; name_en: string; name_ar: string }
export interface RawReqJoinRow {
  id: string; visa_type_id?: string; scholarship_id?: string; document_type_id: string;
  needs_translation: boolean; legalisation_or_apostille: boolean | null; applies_to: string | null;
  source_label: string | null; notes: string | null;
}

const optText = (v: unknown): string | null => (typeof v === "string" ? v : null);

function colToLocale(col: "name_fr" | "name_en" | "name_ar"): AppLocale {
  return col === "name_fr" ? "fr" : col === "name_ar" ? "ar" : "en";
}

export function mapReqRowToSummary(
  row: RawReqJoinRow,
  docTypeMap: ReadonlyMap<string, RawRefDocType>,
  col: "name_fr" | "name_en" | "name_ar",
  countryCode?: string | null,
): RequirementDocSummary {
  const dt = docTypeMap.get(row.document_type_id);
  const code = dt?.code ?? "";
  const rawName = dt?.[col] ?? row.source_label ?? "";
  return {
    id: row.id, documentTypeId: row.document_type_id, documentCode: code,
    documentName: resolveDocumentDisplayName(code, rawName, colToLocale(col), countryCode),
    needsTranslation: row.needs_translation,
    legalisationOrApostille: row.legalisation_or_apostille, appliesTo: row.applies_to,
    sourceLabel: row.source_label, notes: row.notes,
  };
}

export function mapScholarshipRow(opts: {
  s: Record<string, unknown>;
  reqs: RawReqJoinRow[];
  countryById: ReadonlyMap<string, RawRefCountry>;
  docTypeMap: ReadonlyMap<string, RawRefDocType>;
  univNames: ReadonlyMap<string, string>;
  col: "name_fr" | "name_en" | "name_ar";
}): ScholarshipCatalogItem {
  const { s, col } = opts;
  const countryId = optText(s.country_id);
  const country = countryId ? opts.countryById.get(countryId) : undefined;
  const universityId = optText(s.university_id);
  const rawUni = optText(s.university_name_raw);
  return {
    id: String(s.id), name: String(s.name), provider: optText(s.provider), countryId,
    countryCode: country?.code ?? null, countryName: country ? country[col] : null,
    countryLabel: optText(s.country_label), universityId,
    universityName: (universityId ? opts.univNames.get(universityId) : null) ?? rawUni,
    levels: Array.isArray(s.levels) ? (s.levels as string[]) : [], fields: optText(s.fields),
    studyFieldIds: Array.isArray(s.study_field_ids) ? (s.study_field_ids as string[]) : [],
    isAllFields: Boolean(s.is_all_fields), isMesrs: Boolean(s.is_mesrs),
    amountText: optText(s.amount_text), durationText: optText(s.duration_text),
    deadlineText: optText(s.deadline_text), url: optText(s.url),
    eligibilityForTunisians: optText(s.eligibility_for_tunisians),
    howToApply: optText(s.how_to_apply), notes: optText(s.notes), source: optText(s.source),
    sourceUrls: parseStringArray(s.source_urls), lastCheckedAt: optText(s.last_checked_at),
    isActive: Boolean(s.is_active),
    requirements: opts.reqs.map((r) => mapReqRowToSummary(r, opts.docTypeMap, col, country?.code)),
    rawRequiredDocuments: parseRawDocSpecs(s.raw_required_documents),
  };
}

export function mapStudentFileRow(opts: {
  row: { id: string; student_id: string; kind: string; country_id: string | null; visa_type_id: string | null; visa_type: string | null; scholarship_id: string | null; status: string; created_at: string };
  countryById: ReadonlyMap<string, RawRefCountry>;
  visaById: ReadonlyMap<string, VisaTypeOption>;
  schById: ReadonlyMap<string, ScholarshipCatalogItem>;
  col: "name_fr" | "name_en" | "name_ar";
}): StudentFileRecord {
  const { row, col } = opts;
  const c = row.country_id ? opts.countryById.get(row.country_id) : undefined;
  const v = row.visa_type_id ? opts.visaById.get(row.visa_type_id) : undefined;
  const sc = row.scholarship_id ? opts.schById.get(row.scholarship_id) : undefined;
  return {
    id: row.id, studentId: row.student_id, kind: row.kind as StudentFileKind,
    countryId: row.country_id, countryCode: c ? c.code : null, countryName: c ? c[col] : null,
    visaTypeId: row.visa_type_id, visaType: row.visa_type, visaName: v ? v.visaName : null,
    scholarshipId: row.scholarship_id, scholarshipName: sc ? sc.name : null,
    scholarshipProvider: sc ? sc.provider : null, amountText: sc ? sc.amountText : null,
    deadlineText: sc ? sc.deadlineText : null, url: sc ? sc.url : null,
    status: row.status as StudentFileStatus, createdAt: row.created_at,
  };
}

export function mapVisaGuideRow(opts: {
  v: Record<string, unknown>;
  sourceVisa: Record<string, unknown> | undefined;
  country: { id: string; code: string; name: string };
  reqs: RawReqJoinRow[];
  docTypeMap: ReadonlyMap<string, RawRefDocType>;
  col: "name_fr" | "name_en" | "name_ar";
}): VisaGuideItem {
  const { v, sourceVisa, country } = opts;
  const pick = (key: string) => optText(v[key]) ?? optText(sourceVisa?.[key]);
  const rawDocs = sourceVisa && v.docs_source_visa_type_id ? sourceVisa.raw_required_documents : v.raw_required_documents;
  return {
    id: String(v.id), countryId: country.id, countryCode: country.code, countryName: country.name,
    visaType: String(v.visa_type), visaName: pick("visa_name"),
    docsSourceVisaTypeId: optText(v.docs_source_visa_type_id),
    docsSourceVisaTypeName: sourceVisa ? optText(sourceVisa.visa_name) ?? optText(sourceVisa.visa_type) : null,
    visaFee: pick("visa_fee"), otherFees: pick("other_fees"), processingTime: pick("processing_time"),
    financialRequirement: pick("financial_requirement"), whereToApply: pick("where_to_apply"),
    howToApply: pick("how_to_apply"), afterArrival: pick("after_arrival"),
    notes: optText(v.notes), source: optText(v.source),
    sourceUrls: parseStringArray(v.source_urls), lastCheckedAt: optText(v.last_checked_at),
    requirements: opts.reqs.map((r) => mapReqRowToSummary(r, opts.docTypeMap, opts.col, country.code)),
    rawRequiredDocuments: parseRawDocSpecs(rawDocs),
  };
}
