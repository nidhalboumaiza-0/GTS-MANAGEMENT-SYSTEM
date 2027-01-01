import "server-only";
import { z } from "zod";
import { TRAINING_CENTER_KIND } from "@/features/universities";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import {
  localeNameCol,
  mapScholarshipRow,
  mapStudentFileRow,
  mapVisaGuideRow,
  type RawRefCountry,
  type RawRefDocType,
  type RawReqJoinRow,
} from "./queries-helpers";
import type {
  ScholarshipCatalogItem,
  StudentFileRecord,
  StudentFilesBundle,
  VisaGuideItem,
  VisaTypeOption,
} from "./types";

const uuidSchema = z.string().uuid();

async function fetchCommonRefs(sb: StaffSession["supabase"]) {
  const [countriesRes, docTypesRes, unisRes] = await Promise.all([
    sb.from("countries").select("id, code, name_fr, name_en, name_ar").order("sort_order"),
    sb.from("document_types").select("id, code, name_fr, name_en, name_ar").order("sort_order"),
    sb.from("universities").select("id, name").neq("kind", TRAINING_CENTER_KIND),
  ]);
  return {
    countries: (countriesRes.data ?? []) as RawRefCountry[],
    docTypes: (docTypesRes.data ?? []) as RawRefDocType[],
    univNames: new Map((unisRes.data ?? []).map((u) => [u.id, u.name])),
  };
}

function indexReqs<T extends { visa_type_id?: string; scholarship_id?: string }>(
  rows: T[],
  key: "visa_type_id" | "scholarship_id",
) {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const id = r[key];
    if (!id) continue;
    const arr = map.get(id) ?? [];
    arr.push(r);
    map.set(id, arr);
  }
  return map;
}

function assembleScholarships(opts: {
  rows: Array<Record<string, unknown>>;
  reqs: RawReqJoinRow[];
  countryById: ReadonlyMap<string, RawRefCountry>;
  docTypeMap: ReadonlyMap<string, RawRefDocType>;
  univNames: ReadonlyMap<string, string>;
  col: "name_fr" | "name_en" | "name_ar";
}): ScholarshipCatalogItem[] {
  const reqsBySch = indexReqs(opts.reqs, "scholarship_id");
  return opts.rows.map((s) =>
    mapScholarshipRow({ ...opts, s, reqs: reqsBySch.get(String(s.id)) ?? [] }),
  );
}

function splitStudentFileRecords(opts: {
  rows: Array<{
    id: string; student_id: string; kind: string; country_id: string | null;
    visa_type_id: string | null; visa_type: string | null; scholarship_id: string | null;
    status: string; created_at: string;
  }>;
  countryById: ReadonlyMap<string, RawRefCountry>;
  visaById: ReadonlyMap<string, VisaTypeOption>;
  schById: ReadonlyMap<string, ScholarshipCatalogItem>;
  col: "name_fr" | "name_en" | "name_ar";
}) {
  const visaFiles: StudentFileRecord[] = [];
  const scholarshipFiles: StudentFileRecord[] = [];
  for (const row of opts.rows) {
    const rec = mapStudentFileRow({ ...opts, row });
    if (rec.kind === "visa") visaFiles.push(rec);
    else scholarshipFiles.push(rec);
  }
  return { visaFiles, scholarshipFiles };
}

const STUDENT_FILE_COLUMNS = "id, student_id, kind, country_id, visa_type_id, visa_type, scholarship_id, status, created_at";
const SCHOLARSHIP_COLUMNS = "id, name, provider, country_id, country_label, university_id, university_name_raw, levels, fields, study_field_ids, is_all_fields, is_mesrs, amount_text, duration_text, deadline_text, url, eligibility_for_tunisians, how_to_apply, notes, source, source_urls, last_checked_at, is_active, raw_required_documents";
const VISA_TYPE_COLUMNS = "id, country_id, visa_type, visa_name, docs_source_visa_type_id, visa_fee, other_fees, processing_time, financial_requirement, where_to_apply, how_to_apply, after_arrival, notes, source, source_urls, last_checked_at, raw_required_documents";
const VISA_REQ_COLUMNS = "id, visa_type_id, document_type_id, needs_translation, legalisation_or_apostille, applies_to, source_label, notes";
const SCH_REQ_COLUMNS = "id, scholarship_id, document_type_id, needs_translation, legalisation_or_apostille, applies_to, source_label, notes";

export async function getStudentFilesBundle(
  locale: AppLocale,
  studentId: string,
): Promise<StudentFilesBundle> {
  const empty: StudentFilesBundle = { visaFiles: [], scholarshipFiles: [], availableVisaTypes: [], availableScholarships: [] };
  const session = await requireUser({ locale });
  if (!uuidSchema.safeParse(studentId).success) return empty;

  const [refs, filesRes, visasRes, schRes, schReqsRes] = await Promise.all([
    fetchCommonRefs(session.supabase),
    session.supabase.from("student_files").select(STUDENT_FILE_COLUMNS).eq("student_id", studentId).neq("kind", "application").order("created_at"),
    session.supabase.from("visa_types").select("id, country_id, visa_type, visa_name, docs_source_visa_type_id").eq("is_active", true).order("visa_type"),
    session.supabase.from("scholarships").select(SCHOLARSHIP_COLUMNS).eq("is_active", true).order("is_mesrs", { ascending: false }).order("name"),
    session.supabase.from("scholarship_requirements").select(SCH_REQ_COLUMNS),
  ]);

  const col = localeNameCol(locale);
  const countryById = new Map(refs.countries.map((c) => [c.id, c]));
  const docTypeMap = new Map(refs.docTypes.map((d) => [d.id, d]));
  const availableVisaTypes: VisaTypeOption[] = (visasRes.data ?? []).map((v) => {
    const c = countryById.get(v.country_id);
    return {
      id: v.id, countryId: v.country_id, countryCode: c?.code ?? "",
      countryName: c?.[col] ?? "", visaType: v.visa_type,
      visaName: v.visa_name, docsSourceVisaTypeId: v.docs_source_visa_type_id,
    };
  });
  const availableScholarships = assembleScholarships({
    rows: (schRes.data ?? []) as Array<Record<string, unknown>>,
    reqs: (schReqsRes.data ?? []) as RawReqJoinRow[],
    countryById, docTypeMap, univNames: refs.univNames, col,
  });
  const { visaFiles, scholarshipFiles } = splitStudentFileRecords({
    rows: filesRes.data ?? [],
    countryById,
    visaById: new Map(availableVisaTypes.map((v) => [v.id, v])),
    schById: new Map(availableScholarships.map((s) => [s.id, s])),
    col,
  });
  return { visaFiles, scholarshipFiles, availableVisaTypes, availableScholarships };
}

export async function getCountryVisaGuides(
  locale: AppLocale,
  countryCode: string,
): Promise<{ country: { id: string; code: string; name: string }; guides: VisaGuideItem[] } | null> {
  const session = await requireUser({ locale });
  const refs = await fetchCommonRefs(session.supabase);
  const col = localeNameCol(locale);
  const countryRow = refs.countries.find((c) => c.code.toLowerCase() === countryCode.trim().toLowerCase());
  if (!countryRow) return null;

  const country = { id: countryRow.id, code: countryRow.code, name: countryRow[col] };
  const [visasRes, reqsRes] = await Promise.all([
    session.supabase.from("visa_types").select(VISA_TYPE_COLUMNS).eq("country_id", country.id).eq("is_active", true).order("visa_type"),
    session.supabase.from("visa_requirements").select(VISA_REQ_COLUMNS).eq("country_id", country.id),
  ]);

  const docTypeMap = new Map(refs.docTypes.map((d) => [d.id, d]));
  const reqsByVisa = indexReqs((reqsRes.data ?? []) as RawReqJoinRow[], "visa_type_id");
  const visaRows = (visasRes.data ?? []) as Array<Record<string, unknown>>;
  const byId = new Map(visaRows.map((v) => [String(v.id), v]));

  const guides = visaRows.map((v) => {
    const srcId = typeof v.docs_source_visa_type_id === "string" ? v.docs_source_visa_type_id : null;
    const effectiveId = srcId ?? String(v.id);
    return mapVisaGuideRow({
      v,
      sourceVisa: srcId ? byId.get(srcId) : undefined,
      country,
      reqs: reqsByVisa.get(effectiveId) ?? [],
      docTypeMap,
      col,
    });
  });

  return { country, guides };
}

export async function getExplorerScholarships(
  locale: AppLocale,
  filter: { countryId?: string; universityId?: string; includeInactive?: boolean },
): Promise<ScholarshipCatalogItem[]> {
  const session = await requireUser({ locale });
  const [refs, schRes, reqsRes] = await Promise.all([
    fetchCommonRefs(session.supabase),
    session.supabase.from("scholarships").select(SCHOLARSHIP_COLUMNS).order("is_mesrs", { ascending: false }).order("name"),
    session.supabase.from("scholarship_requirements").select(SCH_REQ_COLUMNS),
  ]);

  const col = localeNameCol(locale);
  const all = assembleScholarships({
    rows: (schRes.data ?? []) as Array<Record<string, unknown>>,
    reqs: (reqsRes.data ?? []) as RawReqJoinRow[],
    countryById: new Map(refs.countries.map((c) => [c.id, c])),
    docTypeMap: new Map(refs.docTypes.map((d) => [d.id, d])),
    univNames: refs.univNames,
    col,
  });

  return all.filter((s) => {
    if (!filter.includeInactive && !s.isActive) return false;
    if (filter.universityId) return s.universityId === filter.universityId;
    if (filter.countryId) return s.countryId === filter.countryId || s.countryId === null;
    return true;
  });
}
