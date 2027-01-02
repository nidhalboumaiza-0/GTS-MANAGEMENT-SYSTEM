import "server-only";
import { resolveDocumentDisplayName } from "@/features/documents";
import { FORMATION_PRO_LEVEL_CODE } from "@/features/universities";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { computeStudentFinanceTotals } from "./currency";
import { buildRequiredDocsByApp } from "./queries-required-docs";
import { buildSuggestedTrainingCentres, buildSuggestedUniversities } from "./queries-suggested";
import { fetchAppPreselectedCountryId, fetchPlatforms, fetchTrackCatalogs, getTodayInTunis, groupAppFeesByApp, localeNameCol } from "./queries-helpers";
import type {
  ApplicationDocumentItem,
  ApplicationFeeItem,
  ApplicationListItem,
  ApplicationRequiredDocItem,
  ApplicationStatus,
  StudentApplicationsBundle,
  StudentPaymentItem,
} from "./types";

export { getStartApplicationStudents, getUniversityAgencyHistory } from "./explorer-queries";

const HAVE_DOC_STATUSES = new Set(["received", "to_translate", "translated", "validated"]);
const APP_COLUMNS = "id, student_id, university_id, program_id, platform_id, applied_on, is_free, expected_fee_amount, expected_fee_currency, status, status_set_by_ai, status_confirmed_at, note";
const FEE_COLUMNS = "id, application_id, student_id, amount, currency, paid_on, paid_by, receipt_path, recorded_by, created_at";
const APP_DOC_COLUMNS = "application_id, document_type_id, sent_on";
const PAYMENT_COLUMNS = "id, student_id, amount, currency, received_on, note, recorded_by, created_at";
type AppRow = Pick<Database["public"]["Tables"]["applications"]["Row"], "id" | "student_id" | "university_id" | "program_id" | "platform_id" | "applied_on" | "is_free" | "expected_fee_amount" | "expected_fee_currency" | "status" | "status_set_by_ai" | "status_confirmed_at" | "note">;
type FeeRow = Pick<Database["public"]["Tables"]["application_fees"]["Row"], "id" | "application_id" | "student_id" | "amount" | "currency" | "paid_on" | "paid_by" | "receipt_path" | "recorded_by" | "created_at">;
type AppDocRow = Pick<Database["public"]["Tables"]["application_documents"]["Row"], "application_id" | "document_type_id" | "sent_on">;

async function fetchRefs(supabase: StaffSession["supabase"], locale: AppLocale) {
  const col = localeNameCol(locale);
  const [countriesRes, levelsRes, fieldsRes, docTypesRes, profilesRes] = await Promise.all([
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    supabase.from("levels").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).neq("code", FORMATION_PRO_LEVEL_CODE).order("sort_order", { ascending: true }),
    supabase.from("study_fields").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    supabase.from("document_types").select("id, code, name_fr, name_en, name_ar, sort_order").eq("is_active", true).order("sort_order", { ascending: true }),
    supabase.from("profiles").select("id, full_name"),
  ]);

  const countries = (countriesRes.data ?? []).map((c) => ({ id: c.id, code: c.code, name: c[col] }));
  const levels = (levelsRes.data ?? []).map((l) => ({ id: l.id, code: l.code, name: l[col] }));
  const studyFields = (fieldsRes.data ?? []).map((f) => ({ id: f.id, code: f.code, name: f[col] }));
  const docTypes = (docTypesRes.data ?? []).map((d) => ({ id: d.id, code: d.code, name: d[col] }));

  return {
    countries, levels, studyFields, docTypes,
    countryById: new Map(countries.map((c) => [c.id, c])),
    countryCodeById: new Map(countries.map((c) => [c.id, c.code])),
    levelNameById: new Map(levels.map((l) => [l.id, l.name])),
    levelCodeById: new Map(levels.map((l) => [l.id, l.code])),
    fieldNameById: new Map(studyFields.map((f) => [f.id, f.name])),
    docTypeById: new Map(docTypes.map((d) => [d.id, d])),
    profilesMap: new Map((profilesRes.data ?? []).map((p) => [p.id, p.full_name])),
  };
}

type RefsBundle = Awaited<ReturnType<typeof fetchRefs>>;

function groupDocsByApp(rows: AppDocRow[], docTypeById: RefsBundle["docTypeById"]): Map<string, ApplicationDocumentItem[]> {
  const map = new Map<string, ApplicationDocumentItem[]>();
  for (const d of rows) {
    const dt = docTypeById.get(d.document_type_id);
    const list = map.get(d.application_id) ?? [];
    list.push({ documentTypeId: d.document_type_id, documentCode: dt?.code ?? "", documentName: dt?.name ?? "", sentOn: d.sent_on });
    map.set(d.application_id, list);
  }
  return map;
}

type UnivSummaryRow = { id: string; kind: string; name: string; country_id: string; website_url: string | null; application_url: string | null };

function pickUnivDisplay(u: UnivSummaryRow | undefined, countryById: RefsBundle["countryById"]) {
  if (!u) return { universityKind: undefined, universityName: "", countryId: "", countryCode: "", countryName: "", websiteUrl: null, applicationUrl: null };
  const c = countryById.get(u.country_id);
  return { universityKind: u.kind as ApplicationListItem["universityKind"], universityName: u.name, countryId: u.country_id, countryCode: c?.code ?? "", countryName: c?.name ?? "", websiteUrl: u.website_url, applicationUrl: u.application_url };
}

function toApplicationListItem(
  a: AppRow,
  univMap: Map<string, UnivSummaryRow>,
  progMap: Map<string, string>,
  docsByApp: Map<string, ApplicationDocumentItem[]>,
  feesByApp: Map<string, ApplicationFeeItem[]>,
  requiredByApp: Map<string, ApplicationRequiredDocItem[]>,
  refs: RefsBundle,
): ApplicationListItem {
  const univ = pickUnivDisplay(univMap.get(a.university_id), refs.countryById);
  return {
    id: a.id, studentId: a.student_id, universityId: a.university_id, ...univ,
    programId: a.program_id, programName: a.program_id ? (progMap.get(a.program_id) ?? null) : null,
    platformId: a.platform_id, platformName: a.platform_id ? (univMap.get(a.platform_id)?.name ?? null) : null,
    appliedOn: a.applied_on, isFree: a.is_free, expectedFeeAmount: a.expected_fee_amount,
    expectedFeeCurrency: a.expected_fee_currency, status: a.status as ApplicationStatus,
    statusSetByAi: a.status_set_by_ai, statusConfirmedAt: a.status_confirmed_at,
    note: a.note,
    documents: docsByApp.get(a.id) ?? [], requiredDocs: requiredByApp.get(a.id) ?? [], fees: feesByApp.get(a.id) ?? [],
  };
}

async function hydrateStudentApps(
  supabase: StaffSession["supabase"],
  locale: AppLocale,
  appRows: AppRow[],
  feeRows: FeeRow[],
  refs: RefsBundle,
  ctx: { studentLevelId: string; studentStudyPath: "university" | "training_center" | "both"; applicationFileId: string | null; studentDocs: Array<{ id: string; document_type_id: string; student_file_id: string | null; status: string; excluded_at: string | null }> },
) {
  const appIds = appRows.map((a) => a.id);
  const univIds = [...new Set(appRows.flatMap((a) => [a.university_id, a.platform_id].filter((x): x is string => Boolean(x))))];
  const progIds = [...new Set(appRows.map((a) => a.program_id).filter((x): x is string => Boolean(x)))];

  const [appDocsRes, appUnivsRes, appProgsRes] = await Promise.all([
    appIds.length > 0 ? supabase.from("application_documents").select(APP_DOC_COLUMNS).in("application_id", appIds) : Promise.resolve({ data: [] }),
    univIds.length > 0 ? supabase.from("universities").select("id, kind, name, country_id, website_url, application_url").in("id", univIds) : Promise.resolve({ data: [] }),
    progIds.length > 0 ? supabase.from("university_programs").select("id, name, level_id").in("id", progIds) : Promise.resolve({ data: [] }),
  ]);

  const univMap = new Map((appUnivsRes.data ?? []).map((u) => [u.id, u]));
  const progMap = new Map((appProgsRes.data ?? []).map((p) => [p.id, p.name]));
  const progLevelById = new Map((appProgsRes.data ?? []).map((p) => [p.id, p.level_id]));
  const docsByApp = groupDocsByApp(appDocsRes.data ?? [], refs.docTypeById);
  const requiredByApp = await buildRequiredDocsByApp({
    supabase, locale, appRows, studentLevelId: ctx.studentLevelId, studentStudyPath: ctx.studentStudyPath,
    univCountryById: new Map((appUnivsRes.data ?? []).map((u) => [u.id, u.country_id])),
    progLevelById, countryCodeById: refs.countryCodeById, docTypeById: refs.docTypeById,
    docsByApp, studentDocs: ctx.studentDocs, applicationFileId: ctx.applicationFileId,
  });
  const feesByApp = groupAppFeesByApp(feeRows, refs.profilesMap);
  return appRows.map((a) => toApplicationListItem(a, univMap, progMap, docsByApp, feesByApp, requiredByApp, refs));
}

function buildCleanDocumentOptions(
  docTypes: RefsBundle["docTypes"],
  hasDocSet: Set<string>,
  usedDocTypeIds: Set<string>,
  locale: AppLocale,
  countryCode?: string | null,
): StudentApplicationsBundle["documentOptions"] {
  const TEMP_CODE_RE = /_\d{10,}$/;
  const sorted = [...docTypes].sort((a, b) => Number(TEMP_CODE_RE.test(a.code)) - Number(TEMP_CODE_RE.test(b.code)));
  const seenNames = new Set<string>();
  const out: StudentApplicationsBundle["documentOptions"] = [];

  for (const dt of sorted) {
    const isTemp = TEMP_CODE_RE.test(dt.code);
    const displayName = resolveDocumentDisplayName(dt.code, dt.name, locale, countryCode);
    const normName = displayName.trim().toLowerCase();
    if (!usedDocTypeIds.has(dt.id) && (isTemp || seenNames.has(normName))) continue;
    seenNames.add(normName);
    out.push({ documentTypeId: dt.id, code: dt.code, name: displayName, alreadyHasStudentDoc: hasDocSet.has(dt.id) });
  }
  return out;
}

function mapPayments(rows: Database["public"]["Tables"]["student_payments"]["Row"][], profilesMap: Map<string, string>): StudentPaymentItem[] {
  return rows.map((p) => ({
    id: p.id, studentId: p.student_id, amount: p.amount, currency: p.currency, receivedOn: p.received_on,
    note: p.note, recordedByName: profilesMap.get(p.recorded_by) ?? "", createdAt: p.created_at,
  }));
}

function collectUsedDocTypeIds(applications: ApplicationListItem[], effRows: Array<{ document_type_id: string }>): Set<string> {
  return new Set([...applications.flatMap((a) => a.documents.map((d) => d.documentTypeId)), ...effRows.map((r) => r.document_type_id)]);
}

async function fetchStudentAppRawData(
  supabase: StaffSession["supabase"],
  studentId: string,
  studentMeta: { countryId: string; levelId: string; studyPath: "university" | "training_center" | "both" },
  countryCodeById: Map<string, string>,
  preselectedUniversityId?: string,
) {
  const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: Array<{ document_type_id: string }> | null }>;
  const [appsRes, feesRes, paymentsRes, studentDocsRes, appFileRes, effectiveRes, platforms, preCountry] = await Promise.all([
    supabase.from("applications").select(APP_COLUMNS).eq("student_id", studentId).order("applied_on", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("application_fees").select(FEE_COLUMNS).eq("student_id", studentId).order("paid_on", { ascending: false }),
    supabase.from("student_payments").select(PAYMENT_COLUMNS).eq("student_id", studentId).order("received_on", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("student_documents").select("id, document_type_id, student_file_id, status, excluded_at").eq("student_id", studentId),
    supabase.from("student_files").select("id").eq("student_id", studentId).eq("kind", "application").maybeSingle(),
    rpc("effective_requirements", { p_country_id: studentMeta.countryId, p_level_id: studentMeta.levelId, p_study_path: studentMeta.studyPath }),
    fetchPlatforms(supabase, countryCodeById),
    fetchAppPreselectedCountryId(supabase, preselectedUniversityId),
  ]);
  return {
    appRows: appsRes.data ?? [], feeRows: feesRes.data ?? [],
    paymentRows: (paymentsRes.data ?? []) as Database["public"]["Tables"]["student_payments"]["Row"][],
    studentDocs: studentDocsRes.data ?? [], applicationFileId: appFileRes.data?.id ?? null,
    effRows: effectiveRes.data ?? [], platforms, preCountry,
  };
}

async function fetchTrackCatalogsAndSuggestions(
  supabase: StaffSession["supabase"],
  studentMeta: { countryId: string; levelId: string; studyPath: "university" | "training_center" | "both"; desiredStudyFieldId: string | null },
  extraCountryId: string | null,
  refs: RefsBundle,
  appliedIds: Set<string>,
) {
  const wantsUniv = studentMeta.studyPath !== "training_center";
  const wantsCentre = studentMeta.studyPath !== "university";
  const [catalogs, suggestedUniversities, suggestedTrainingCentres] = await Promise.all([
    fetchTrackCatalogs(supabase, { countryId: studentMeta.countryId, extraCountryId, studyPath: studentMeta.studyPath }, refs.levelNameById, refs.fieldNameById),
    wantsUniv ? buildSuggestedUniversities(supabase, studentMeta, refs, appliedIds) : Promise.resolve([]),
    wantsCentre ? buildSuggestedTrainingCentres(supabase, studentMeta, refs, appliedIds) : Promise.resolve([]),
  ]);
  return { ...catalogs, suggestedUniversities, suggestedTrainingCentres };
}

export async function getStudentApplicationsData(
  locale: AppLocale,
  studentId: string,
  studentMeta: { countryId: string; levelId: string; studyPath?: "university" | "training_center" | "both"; desiredStudyFieldId: string | null },
  preselectedUniversityId?: string,
): Promise<StudentApplicationsBundle> {
  const session = await requireUser({ locale });
  const studyPath = studentMeta.studyPath ?? "university";
  const refs = await fetchRefs(session.supabase, locale);
  const raw = await fetchStudentAppRawData(session.supabase, studentId, { ...studentMeta, studyPath }, refs.countryCodeById, preselectedUniversityId);
  const extraCountryId = raw.preCountry && raw.preCountry !== studentMeta.countryId ? raw.preCountry : null;
  const [applications, trackData] = await Promise.all([
    hydrateStudentApps(session.supabase, locale, raw.appRows, raw.feeRows, refs, { studentLevelId: studentMeta.levelId, studentStudyPath: studyPath, applicationFileId: raw.applicationFileId, studentDocs: raw.studentDocs }),
    fetchTrackCatalogsAndSuggestions(session.supabase, { ...studentMeta, studyPath }, extraCountryId, refs, new Set(raw.appRows.map((a) => a.university_id))),
  ]);
  const hasDocSet = new Set(raw.studentDocs.filter((d) => !d.excluded_at && HAVE_DOC_STATUSES.has(d.status)).map((d) => d.document_type_id));
  return {
    applicationFileId: raw.applicationFileId, applications,
    payments: mapPayments(raw.paymentRows, refs.profilesMap),
    financeByCurrency: computeStudentFinanceTotals(raw.feeRows, raw.paymentRows),
    ...trackData, countries: refs.countries, levels: refs.levels, studyFields: refs.studyFields, platforms: raw.platforms,
    documentOptions: buildCleanDocumentOptions(refs.docTypes, hasDocSet, collectUsedDocTypeIds(applications, raw.effRows), locale, refs.countryCodeById.get(studentMeta.countryId)),
    todayTunis: getTodayInTunis(),
  };
}
