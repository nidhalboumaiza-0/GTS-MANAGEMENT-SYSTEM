import type { StaffSession } from "@/lib/auth";
import type { AppLocale } from "@/i18n/routing";
import { getPassportExpiryState } from "./passport-expiry";
import type { StudentsFilterState } from "./search-filters";
import type {
  StudentCountryOption,
  StudentFileStatus,
  StudentListItem,
  StudentMonthCount,
  StudentsFilterOptions,
} from "./types";

export interface RpcStudentSearchRow {
  id: string;
  first_name: string;
  last_name: string;
  name_ar: string | null;
  country_id: string;
  level_id: string;
  desired_study_field_id: string | null;
  assigned_to: string;
  registered_on: string;
  status: StudentFileStatus;
  passport_expiry: string | null;
  masked_passport: string | null;
}

export interface RpcStudentSearchPayload {
  total_count: number;
  month_counts: StudentMonthCount[];
  items: RpcStudentSearchRow[];
}

function localeNameCol(locale: AppLocale) {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

function parseBooleanFilter(value: "yes" | "no" | undefined): boolean | undefined {
  if (value === "yes") return true;
  if (value === "no") return false;
  return undefined;
}

export function buildYearOptions(monthCounts: StudentMonthCount[], selectedYear?: number): number[] {
  const currentYear = new Date().getUTCFullYear();
  const years = new Set<number>();
  for (let y = 2024; y <= currentYear + 2; y += 1) years.add(y);
  for (const mc of monthCounts) {
    const parsed = Number.parseInt(mc.month.slice(0, 4), 10);
    if (Number.isInteger(parsed)) years.add(parsed);
  }
  if (selectedYear) years.add(selectedYear);
  return [...years].sort((a, b) => b - a);
}

export async function fetchStudentsSearchBundle(supabase: StaffSession["supabase"]) {
  return Promise.all([
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar, sort_order, is_active").order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    supabase.from("levels").select("id, code, name_fr, name_en, name_ar, sort_order, is_active").order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    supabase.from("study_fields").select("id, code, name_fr, name_en, name_ar, sort_order, is_active").order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    supabase.from("profiles").select("id, full_name, is_active").order("full_name", { ascending: true }),
    supabase.from("universities").select("id, name").order("name", { ascending: true }),
    supabase.from("scholarships").select("id, name").order("name", { ascending: true }),
  ]);
}

export function buildStudentsFilterOptions(
  bundle: Awaited<ReturnType<typeof fetchStudentsSearchBundle>>,
  locale: AppLocale,
  monthCounts: StudentMonthCount[],
  selectedYear?: number,
): StudentsFilterOptions {
  const [countriesRes, levelsRes, fieldsRes, profilesRes, universitiesRes, scholarshipsRes] = bundle;
  const col = localeNameCol(locale);
  return {
    countries: (countriesRes.data ?? []).filter((c) => c.is_active).map((c) => ({ id: c.id, code: c.code, name: c[col] })),
    levels: (levelsRes.data ?? []).filter((l) => l.is_active).map((l) => ({ id: l.id, code: l.code, name: l[col] })),
    studyFields: (fieldsRes.data ?? []).filter((f) => f.is_active).map((f) => ({ id: f.id, code: f.code, name: f[col] })),
    staffMembers: (profilesRes.data ?? []).filter((p) => p.is_active).map((p) => ({ id: p.id, fullName: p.full_name })),
    universities: (universitiesRes.data ?? []).map((u) => ({ id: u.id, name: u.name })),
    scholarships: (scholarshipsRes.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    years: buildYearOptions(monthCounts, selectedYear),
  };
}

export async function runStudentsSearchRpc(
  supabase: StaffSession["supabase"],
  opts: { filters: StudentsFilterState; countryId?: string; levelId?: string; pageSize: number },
): Promise<RpcStudentSearchPayload> {
  const { filters } = opts;
  const { data, error } = await supabase.rpc("search_students", {
    p_tab: filters.tab,
    p_country_id: opts.countryId,
    p_year: filters.year,
    p_month: filters.month,
    p_level_id: opts.levelId,
    p_status: filters.status,
    p_assigned_to: filters.assignedTo,
    p_university_id: filters.universityId,
    p_field_id: filters.fieldId,
    p_app_status: filters.appStatus,
    p_owed_only: filters.owedOnly,
    p_has_visa: parseBooleanFilter(filters.hasVisa),
    p_visa_status: filters.visaStatus,
    p_has_scholarship: parseBooleanFilter(filters.hasScholarship),
    p_scholarship_id: filters.scholarshipId,
    p_missing_docs: Boolean(filters.missingDocs),
    p_passport_expiring: Boolean(filters.passportExpiring),
    p_owed_days: filters.owedDays,
    p_q: filters.q,
    p_page: filters.page,
    p_page_size: opts.pageSize,
  });
  if (error) throw new Error(`Failed searching students: ${error.message}`);
  const payload = (data ?? {}) as Partial<RpcStudentSearchPayload>;
  return {
    total_count: payload.total_count ?? 0,
    month_counts: Array.isArray(payload.month_counts) ? payload.month_counts : [],
    items: Array.isArray(payload.items) ? payload.items : [],
  };
}

export function buildDocProgressMap(rows: Array<{ student_id: string; is_required: boolean; status: string }>) {
  const map = new Map<string, { required: number; validated: number }>();
  for (const row of rows) {
    if (!row.is_required) continue;
    const entry = map.get(row.student_id) ?? { required: 0, validated: 0 };
    entry.required += 1;
    if (row.status === "validated") entry.validated += 1;
    map.set(row.student_id, entry);
  }
  return map;
}

export function buildLookupMaps(
  countries: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
  levels: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
  profiles: Array<{ id: string; full_name: string; is_active: boolean }>,
  col: "name_fr" | "name_en" | "name_ar",
) {
  return {
    countryById: new Map(countries.map((c) => [c.id, { code: c.code, name: c[col] }])),
    levelById: new Map(levels.map((l) => [l.id, { code: l.code, name: l[col] }])),
    profileById: new Map(profiles.map((p) => [p.id, p.full_name])),
    staffMembers: profiles.filter((p) => p.is_active).map((p) => ({ id: p.id, fullName: p.full_name })),
  };
}

export type ListMaps = ReturnType<typeof buildLookupMaps>;

export function mapStudentSearchRow(
  r: RpcStudentSearchRow,
  progressMap: Map<string, { required: number; validated: number }>,
  maps: ListMaps,
  meta: { warningMonths: number; today: string; userId: string; isAdmin: boolean },
): StudentListItem {
  const country = maps.countryById.get(r.country_id);
  const level = maps.levelById.get(r.level_id);
  const progress = progressMap.get(r.id);
  return {
    id: r.id,
    firstName: r.first_name,
    lastName: r.last_name,
    fullName: `${r.first_name} ${r.last_name}`.trim(),
    nameAr: r.name_ar,
    countryCode: country ? country.code : "",
    countryName: country ? country.name : "",
    levelCode: level ? level.code : "",
    levelName: level ? level.name : "",
    assignedToId: r.assigned_to,
    assignedToName: maps.profileById.get(r.assigned_to) ?? "",
    registeredOn: r.registered_on,
    status: r.status,
    validatedCount: progress ? progress.validated : 0,
    requiredCount: progress ? progress.required : 0,
    passportExpiry: r.passport_expiry,
    passportExpiryState: getPassportExpiryState(r.passport_expiry, meta.warningMonths, meta.today),
    maskedPassport: r.masked_passport,
    canEdit: meta.isAdmin || (r.assigned_to === meta.userId && r.status !== "archived"),
  };
}

export function resolveActiveCountry(
  countries: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
  countryCode: string | undefined,
  col: "name_fr" | "name_en" | "name_ar",
): StudentCountryOption | null {
  const code = (countryCode ?? "").trim().toLowerCase();
  if (!code) return null;
  const matched = countries.find((c) => c.code.toLowerCase() === code);
  return matched ? { id: matched.id, code: matched.code, name: matched[col] } : null;
}

export async function fetchApplicationDocsForPage(supabase: StaffSession["supabase"], ids: string[]) {
  if (!ids.length) return [];
  const { data } = await supabase
    .from("student_documents")
    .select("student_id, is_required, status, student_files!inner(kind)")
    .in("student_id", ids)
    .eq("student_files.kind", "application");
  return data ?? [];
}
