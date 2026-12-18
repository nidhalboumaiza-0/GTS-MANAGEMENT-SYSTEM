import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { computeStudentFinanceTotals } from "./currency";
import { fetchCascadeCountryCatalog, fetchPlatforms, getTodayInTunis, localeNameCol } from "./queries-helpers";
import { buildSuggestedUniversities } from "./queries-suggested";
import type {
  ApplicationDocumentItem,
  ApplicationFeeItem,
  ApplicationListItem,
  ApplicationStatus,
  StartApplicationStudentOption,
  StudentApplicationsBundle,
  StudentPaymentItem,
  UniversityAgencyHistory,
} from "./types";

const uuidSchema = z.string().uuid();
const HAVE_DOC_STATUSES = new Set(["received", "to_translate", "translated", "validated"]);
type AppRow = Database["public"]["Tables"]["applications"]["Row"];
type FeeRow = Database["public"]["Tables"]["application_fees"]["Row"];
type AppDocRow = Database["public"]["Tables"]["application_documents"]["Row"];

async function fetchRefs(supabase: StaffSession["supabase"], locale: AppLocale) {
  const col = localeNameCol(locale);
  const [countriesRes, levelsRes, fieldsRes, docTypesRes, profilesRes] = await Promise.all([
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    supabase.from("levels").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }),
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

function groupFeesByApp(rows: FeeRow[], profilesMap: Map<string, string>): Map<string, ApplicationFeeItem[]> {
  const map = new Map<string, ApplicationFeeItem[]>();
  for (const f of rows) {
    const list = map.get(f.application_id) ?? [];
    list.push({
      id: f.id, applicationId: f.application_id, studentId: f.student_id, amount: f.amount, currency: f.currency,
      paidOn: f.paid_on, paidById: f.paid_by, paidByName: f.paid_by ? (profilesMap.get(f.paid_by) ?? "") : "",
      receiptPath: f.receipt_path, recordedByName: profilesMap.get(f.recorded_by) ?? "", createdAt: f.created_at,
    });
    map.set(f.application_id, list);
  }
  return map;
}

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

type UnivSummaryRow = { id: string; name: string; country_id: string; website_url: string | null; application_url: string | null };

function pickUnivDisplay(u: UnivSummaryRow | undefined, countryById: RefsBundle["countryById"]) {
  if (!u) {
    return { universityName: "", countryId: "", countryCode: "", countryName: "", websiteUrl: null, applicationUrl: null };
  }
  const c = countryById.get(u.country_id);
  return {
    universityName: u.name,
    countryId: u.country_id,
    countryCode: c?.code ?? "",
    countryName: c?.name ?? "",
    websiteUrl: u.website_url,
    applicationUrl: u.application_url,
  };
}

function toApplicationListItem(
  a: AppRow,
  univMap: Map<string, UnivSummaryRow>,
  progMap: Map<string, string>,
  docsByApp: Map<string, ApplicationDocumentItem[]>,
  feesByApp: Map<string, ApplicationFeeItem[]>,
  refs: RefsBundle,
): ApplicationListItem {
  const univ = pickUnivDisplay(univMap.get(a.university_id), refs.countryById);
  return {
    id: a.id, studentId: a.student_id, universityId: a.university_id, ...univ,
    programId: a.program_id, programName: a.program_id ? (progMap.get(a.program_id) ?? null) : null,
    platformId: a.platform_id, platformName: a.platform_id ? (univMap.get(a.platform_id)?.name ?? null) : null,
    appliedOn: a.applied_on, isFree: a.is_free, expectedFeeAmount: a.expected_fee_amount,
    expectedFeeCurrency: a.expected_fee_currency, status: a.status as ApplicationStatus, note: a.note,
    documents: docsByApp.get(a.id) ?? [], fees: feesByApp.get(a.id) ?? [],
  };
}

function assembleApplications(
  appRows: AppRow[],
  univMap: Map<string, { id: string; name: string; country_id: string; website_url: string | null; application_url: string | null }>,
  progMap: Map<string, string>,
  docsByApp: Map<string, ApplicationDocumentItem[]>,
  feesByApp: Map<string, ApplicationFeeItem[]>,
  refs: RefsBundle,
): ApplicationListItem[] {
  return appRows.map((a) => toApplicationListItem(a, univMap, progMap, docsByApp, feesByApp, refs));
}

async function hydrateStudentApps(supabase: StaffSession["supabase"], appRows: AppRow[], feeRows: FeeRow[], refs: RefsBundle) {
  const appIds = appRows.map((a) => a.id);
  const univIds = [...new Set(appRows.flatMap((a) => [a.university_id, a.platform_id].filter((x): x is string => Boolean(x))))];
  const progIds = [...new Set(appRows.map((a) => a.program_id).filter((x): x is string => Boolean(x)))];

  const [appDocsRes, appUnivsRes, appProgsRes] = await Promise.all([
    appIds.length > 0 ? supabase.from("application_documents").select("*").in("application_id", appIds) : Promise.resolve({ data: [] }),
    univIds.length > 0 ? supabase.from("universities").select("id, name, country_id, website_url, application_url").in("id", univIds) : Promise.resolve({ data: [] }),
    progIds.length > 0 ? supabase.from("university_programs").select("id, name").in("id", progIds) : Promise.resolve({ data: [] }),
  ]);

  const univMap = new Map((appUnivsRes.data ?? []).map((u) => [u.id, u]));
  const progMap = new Map((appProgsRes.data ?? []).map((p) => [p.id, p.name]));
  return assembleApplications(appRows, univMap, progMap, groupDocsByApp(appDocsRes.data ?? [], refs.docTypeById), groupFeesByApp(feeRows, refs.profilesMap), refs);
}

async function fetchPreselectedCountryId(supabase: StaffSession["supabase"], preselectedUniversityId?: string) {
  if (!preselectedUniversityId || !uuidSchema.safeParse(preselectedUniversityId).success) return null;
  const { data } = await supabase.from("universities").select("country_id").eq("id", preselectedUniversityId).maybeSingle();
  return data?.country_id ?? null;
}

export async function getStudentApplicationsData(
  locale: AppLocale,
  studentId: string,
  studentMeta: { countryId: string; levelId: string; desiredStudyFieldId: string | null },
  preselectedUniversityId?: string,
): Promise<StudentApplicationsBundle> {
  const session = await requireUser({ locale });
  const refs = await fetchRefs(session.supabase, locale);

  const [appsRes, feesRes, paymentsRes, studentDocsRes, platforms, preCountry] = await Promise.all([
    session.supabase.from("applications").select("*").eq("student_id", studentId).order("applied_on", { ascending: false }).order("created_at", { ascending: false }),
    session.supabase.from("application_fees").select("*").eq("student_id", studentId).order("paid_on", { ascending: false }),
    session.supabase.from("student_payments").select("*").eq("student_id", studentId).order("received_on", { ascending: false }).order("created_at", { ascending: false }),
    session.supabase.from("student_documents").select("document_type_id, status").eq("student_id", studentId),
    fetchPlatforms(session.supabase, refs.countryCodeById),
    fetchPreselectedCountryId(session.supabase, preselectedUniversityId),
  ]);

  const appRows = appsRes.data ?? [];
  const extraCountryId = preCountry && preCountry !== studentMeta.countryId ? preCountry : null;
  const [applications, initUnivs, extraUnivs, suggestedUniversities] = await Promise.all([
    hydrateStudentApps(session.supabase, appRows, feesRes.data ?? [], refs),
    fetchCascadeCountryCatalog(session.supabase, studentMeta.countryId, refs.levelNameById, refs.fieldNameById),
    extraCountryId ? fetchCascadeCountryCatalog(session.supabase, extraCountryId, refs.levelNameById, refs.fieldNameById) : Promise.resolve([]),
    buildSuggestedUniversities(session.supabase, studentMeta, refs, new Set(appRows.map((a) => a.university_id))),
  ]);

  const payments: StudentPaymentItem[] = (paymentsRes.data ?? []).map((p) => ({
    id: p.id, studentId: p.student_id, amount: p.amount, currency: p.currency, receivedOn: p.received_on,
    note: p.note, recordedByName: refs.profilesMap.get(p.recorded_by) ?? "", createdAt: p.created_at,
  }));
  const hasDocSet = new Set((studentDocsRes.data ?? []).filter((d) => HAVE_DOC_STATUSES.has(d.status)).map((d) => d.document_type_id));

  return {
    applications, payments, financeByCurrency: computeStudentFinanceTotals(feesRes.data ?? [], paymentsRes.data ?? []),
    suggestedUniversities, countries: refs.countries, levels: refs.levels, studyFields: refs.studyFields, platforms,
    initialUniversities: [...initUnivs, ...extraUnivs],
    documentOptions: refs.docTypes.map((dt) => ({ documentTypeId: dt.id, code: dt.code, name: dt.name, alreadyHasStudentDoc: hasDocSet.has(dt.id) })),
    todayTunis: getTodayInTunis(),
  };
}

export async function getUniversityAgencyHistory(locale: AppLocale, universityId: string): Promise<UniversityAgencyHistory> {
  const session = await requireUser({ locale });
  const empty: UniversityAgencyHistory = { totalCount: 0, preparingCount: 0, submittedCount: 0, acceptedCount: 0, refusedCount: 0, withdrawnCount: 0, entries: [] };
  if (!uuidSchema.safeParse(universityId).success) return empty;

  const { data: rows } = await session.supabase
    .from("applications").select("id, student_id, program_id, applied_on, status")
    .eq("university_id", universityId).order("applied_on", { ascending: false }).order("created_at", { ascending: false });
  if (!rows || rows.length === 0) return empty;

  const refs = await fetchRefs(session.supabase, locale);
  const sIds = [...new Set(rows.map((r) => r.student_id))];
  const pIds = [...new Set(rows.map((r) => r.program_id).filter((x): x is string => Boolean(x)))];
  const [studentsRes, progsRes] = await Promise.all([
    session.supabase.from("students").select("id, first_name, last_name, level_id").in("id", sIds),
    pIds.length > 0 ? session.supabase.from("university_programs").select("id, name").in("id", pIds) : Promise.resolve({ data: [] }),
  ]);

  const studentMap = new Map((studentsRes.data ?? []).map((s) => [s.id, s]));
  const progMap = new Map((progsRes.data ?? []).map((p) => [p.id, p.name]));
  const counts = { preparing: 0, submitted: 0, accepted: 0, refused: 0, withdrawn: 0 };
  const entries = rows.map((r) => {
    const st = r.status as ApplicationStatus;
    counts[st] += 1;
    const student = studentMap.get(r.student_id);
    return {
      applicationId: r.id, studentId: r.student_id,
      studentName: student ? `${student.first_name} ${student.last_name}`.trim() : "",
      levelName: student ? (refs.levelNameById.get(student.level_id) ?? "") : "",
      programName: r.program_id ? (progMap.get(r.program_id) ?? null) : null,
      appliedOn: r.applied_on, status: st,
    };
  });

  return {
    totalCount: rows.length, preparingCount: counts.preparing, submittedCount: counts.submitted,
    acceptedCount: counts.accepted, refusedCount: counts.refused, withdrawnCount: counts.withdrawn, entries,
  };
}

export async function getStartApplicationStudents(locale: AppLocale): Promise<StartApplicationStudentOption[]> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const refs = await fetchRefs(session.supabase, locale);

  let query = session.supabase
    .from("students").select("id, first_name, last_name, country_id, level_id")
    .neq("status", "archived").order("first_name", { ascending: true }).order("last_name", { ascending: true }).limit(500);
  if (!isAdmin) query = query.eq("assigned_to", session.user.id);

  const { data } = await query;
  return (data ?? []).map((s) => {
    const c = refs.countryById.get(s.country_id);
    return {
      id: s.id, fullName: `${s.first_name} ${s.last_name}`.trim(),
      countryCode: c?.code ?? "", countryName: c?.name ?? "", levelName: refs.levelNameById.get(s.level_id) ?? "",
    };
  });
}
