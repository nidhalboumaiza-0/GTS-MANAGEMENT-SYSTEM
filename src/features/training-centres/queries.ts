import "server-only";
import { z } from "zod";
import { TRAINING_CENTER_KIND } from "@/features/universities";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { localeCol, TRAINING_PAGE_SIZE } from "./helpers";
import type {
  TrainingCentreDetail, TrainingCountrySummary, TrainingListFilters, TrainingListItem,
  TrainingListResult, TrainingOwnership, TrainingPickerOption, TrainingProgrammeItem,
  TrainingRefOption, TriState,
} from "./types";

const uuidSchema = z.string().uuid();
type LooseRow = Record<string, unknown>;
type LooseRpc = {
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  from: (table: string) => { select: (cols: string) => { eq: (c: string, v: unknown) => { maybeSingle: () => Promise<{ data: LooseRow | null; error: { message: string } | null }> } } };
};

const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
const boolOrNull = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const mapNamedRef = (row: LooseRow, col: "name_fr" | "name_en" | "name_ar"): TrainingRefOption => ({
  id: String(row.id), code: String(row.code), name: String(row[col] ?? row.name_en ?? ""),
});

export async function getTrainingCentresHome(locale: AppLocale): Promise<{ countries: TrainingCountrySummary[]; isAdmin: boolean }> {
  const session = await requireUser({ locale });
  const col = localeCol(locale);
  const { data } = await (session.supabase as unknown as LooseRpc).rpc("get_training_centres_home");
  const rows = Array.isArray(data) ? (data as LooseRow[]) : [];
  const countries = rows.map((r) => ({
    countryId: String(r.country_id), code: String(r.code), name: String(r[col] ?? r.name_en ?? ""),
    centreCount: Number(r.centre_count ?? 0), visaYesCount: Number(r.visa_yes_count ?? 0),
    topFields: (Array.isArray(r.top_fields) ? (r.top_fields as LooseRow[]) : []).map((f) => ({ ...mapNamedRef(f, col), count: Number(f.count ?? 0) })),
  }));
  return { countries, isAdmin: session.profile.role === "admin" };
}

function mapListItem(r: LooseRow, col: "name_fr" | "name_en" | "name_ar"): TrainingListItem {
  const fieldsRaw = Array.isArray(r.fields) ? (r.fields as LooseRow[]) : [];
  return {
    id: String(r.id), name: String(r.name), nameEn: strOrNull(r.name_en),
    countryId: String(r.country_id), countryCode: String(r.country_code),
    countryName: String(r[`country_${col}`] ?? r.country_name_en ?? ""),
    city: strOrNull(r.city), region: strOrNull(r.region), websiteUrl: strOrNull(r.website_url),
    teachingLanguages: Array.isArray(r.teaching_languages) ? (r.teaching_languages as string[]) : [],
    isActive: Boolean(r.is_active), ownership: strOrNull(r.ownership) as TrainingOwnership | null,
    studentVisa: (strOrNull(r.student_visa) as TriState) ?? "unclear",
    acceptsNonEu: (strOrNull(r.accepts_non_eu) as TriState) ?? "unclear",
    stateRecognised: boolOrNull(r.state_recognised), hasApprenticeship: Boolean(r.has_apprenticeship),
    programmesCount: Number(r.programmes_count ?? 0), isFavourite: Boolean(r.is_favourite),
    fields: fieldsRaw.map((f) => mapNamedRef(f, col)),
  };
}

function buildSearchRpcArgs(filters: TrainingListFilters, isAdmin: boolean) {
  return {
    p_country_code: filters.countryCode ?? null, p_field_code: filters.fieldCode ?? null,
    p_city_or_region: filters.cityOrRegion ?? null, p_teaching_lang: filters.teachingLang ?? null,
    p_student_visa: filters.studentVisa ?? null, p_accepts_non_eu: filters.acceptsNonEu ?? null,
    p_ownership: filters.ownership ?? null,
    p_apprenticeship: filters.apprenticeship === "yes" ? true : filters.apprenticeship === "no" ? false : null,
    p_q: filters.q ?? null, p_show_inactive: isAdmin && Boolean(filters.showInactive),
    p_page: filters.page, p_page_size: TRAINING_PAGE_SIZE,
  };
}

function extractCityOptions(rows: Array<{ city: string | null; region: string | null }>): string[] {
  const locSet = new Set<string>();
  for (const r of rows) { if (r.city) locSet.add(r.city); if (r.region) locSet.add(r.region); }
  return [...locSet].sort((a, b) => a.localeCompare(b));
}

export async function getTrainingCentresList(locale: AppLocale, filters: TrainingListFilters): Promise<TrainingListResult> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const col = localeCol(locale);
  const [countriesRes, fieldsRes, locRes, rpcRes] = await Promise.all([
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }),
    session.supabase.from("study_fields").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    filters.countryCode
      ? session.supabase.from("universities").select("city, region, countries!inner(code)").eq("kind", TRAINING_CENTER_KIND).eq("is_active", true).eq("countries.code", filters.countryCode)
      : Promise.resolve({ data: [] as Array<{ city: string | null; region: string | null }> }),
    (session.supabase as unknown as LooseRpc).rpc("search_training_centres", buildSearchRpcArgs(filters, isAdmin)),
  ]);
  const countries = (countriesRes.data ?? []).map((c) => mapNamedRef(c as unknown as LooseRow, col));
  const payload = (rpcRes.data ?? {}) as { total_count?: number; items?: LooseRow[] };
  const totalCount = Number(payload.total_count ?? 0);
  return {
    country: filters.countryCode ? (countries.find((c) => c.code.toLowerCase() === filters.countryCode?.toLowerCase()) ?? null) : null,
    items: Array.isArray(payload.items) ? payload.items.map((r) => mapListItem(r, col)) : [],
    totalCount, page: filters.page, pageSize: TRAINING_PAGE_SIZE, totalPages: Math.max(1, Math.ceil(totalCount / TRAINING_PAGE_SIZE)),
    fields: (fieldsRes.data ?? []).map((f) => mapNamedRef(f as unknown as LooseRow, col)),
    cityRegionOptions: extractCityOptions((locRes.data ?? []) as Array<{ city: string | null; region: string | null }>),
    isAdmin,
  };
}

function mapProgramme(p: LooseRow, fieldById: Map<string, TrainingRefOption>): TrainingProgrammeItem {
  const fid = strOrNull(p.study_field_id);
  return {
    id: String(p.id), name: String(p.name), diplomaName: strOrNull(p.diploma_name),
    studyFieldId: fid, studyFieldName: fid ? (fieldById.get(fid)?.name ?? null) : null,
    teachingLanguage: strOrNull(p.teaching_language), tuitionText: strOrNull(p.tuition_text),
    durationMonths: numOrNull(p.duration_months), eqfLevel: numOrNull(p.eqf_level),
    isApprenticeship: boolOrNull(p.is_apprenticeship),
    intakeMonths: Array.isArray(p.intake_months) ? (p.intake_months as number[]) : null,
    applicationDeadlineText: strOrNull(p.application_deadline_text), isActive: Boolean(p.is_active),
  };
}

function assembleDetail(input: {
  u: LooseRow; d: LooseRow; country?: TrainingRefOption; fields: TrainingRefOption[];
  programmes: TrainingProgrammeItem[]; relatedUniversity: { id: string; name: string } | null;
  isFavourite: boolean; openReportCount: number; isAdmin: boolean;
}): TrainingCentreDetail {
  const { u, d, country } = input;
  return {
    id: String(u.id), name: String(u.name), nameEn: strOrNull(d.name_en),
    countryId: String(u.country_id), countryCode: country?.code ?? "", countryName: country?.name ?? "",
    city: strOrNull(u.city), region: strOrNull(u.region), websiteUrl: strOrNull(u.website_url),
    contactEmail: strOrNull(u.contact_email), phone: strOrNull(u.phone),
    teachingLanguages: (u.teaching_languages as string[] | null) ?? [],
    notes: strOrNull(u.notes), source: strOrNull(u.source), lastCheckedAt: strOrNull(u.last_checked_at),
    isActive: Boolean(u.is_active), isFavourite: input.isFavourite,
    ownership: strOrNull(d.ownership) as TrainingOwnership | null,
    acceptsNonEu: (strOrNull(d.accepts_non_eu) as TriState) ?? "unclear",
    studentVisa: (strOrNull(d.student_visa) as TriState) ?? "unclear",
    visaType: strOrNull(d.visa_type), visaNotes: strOrNull(d.visa_notes),
    stateRecognised: boolOrNull(d.state_recognised), recognition: strOrNull(d.recognition),
    accommodationHelp: boolOrNull(d.accommodation_help), minimumDiploma: strOrNull(d.minimum_diploma),
    entranceSelection: strOrNull(d.entrance_selection), languageLevel: strOrNull(d.language_level),
    ageRequirement: strOrNull(d.age_requirement), sourceUrls: Array.isArray(d.source_urls) ? (d.source_urls as string[]) : [],
    lastCheckedOn: strOrNull(d.last_checked_on), relatedUniversity: input.relatedUniversity,
    editedByHuman: Boolean(d.edited_by_human), fields: input.fields, programmes: input.programmes,
    openReportCount: input.openReportCount, isAdmin: input.isAdmin,
  };
}

export async function getTrainingCentreDetail(locale: AppLocale, id: string): Promise<TrainingCentreDetail | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const col = localeCol(locale);
  const [uRes, dRes, fLinkRes, progsRes, favRes, countriesRes, fieldsRes, repRes] = await Promise.all([
    session.supabase.from("universities").select("id, name, country_id, city, region, website_url, contact_email, phone, teaching_languages, notes, source, last_checked_at, is_active").eq("id", id).eq("kind", TRAINING_CENTER_KIND).maybeSingle(),
    (session.supabase as unknown as LooseRpc).from("training_center_details").select("*").eq("university_id", id).maybeSingle(),
    session.supabase.from("university_study_fields").select("study_field_id").eq("university_id", id),
    session.supabase.from("university_programs").select("id, name, diploma_name, study_field_id, teaching_language, tuition_text, duration_months, eqf_level, is_apprenticeship, intake_months, application_deadline_text, is_active").eq("university_id", id).order("name", { ascending: true }),
    session.supabase.from("university_favourites").select("university_id").eq("university_id", id).eq("user_id", session.user.id).maybeSingle(),
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    session.supabase.from("study_fields").select("id, code, name_fr, name_en, name_ar"),
    isAdmin ? session.supabase.from("university_reports").select("id", { count: "exact", head: true }).eq("university_id", id).eq("status", "open") : Promise.resolve({ count: 0 }),
  ]);
  if (!uRes.data) return null;
  const d = (dRes.data ?? {}) as LooseRow;
  const relId = strOrNull(d.related_university_id);
  const relRes = relId ? await session.supabase.from("universities").select("id, name").eq("id", relId).maybeSingle() : { data: null };
  const countryById = new Map((countriesRes.data ?? []).map((c) => [c.id, mapNamedRef(c as unknown as LooseRow, col)]));
  const fieldById = new Map((fieldsRes.data ?? []).map((f) => [f.id, mapNamedRef(f as unknown as LooseRow, col)]));
  return assembleDetail({
    u: uRes.data as unknown as LooseRow, d, country: countryById.get(uRes.data.country_id),
    fields: (fLinkRes.data ?? []).map((r) => fieldById.get(r.study_field_id)).filter((x): x is TrainingRefOption => Boolean(x)),
    programmes: (progsRes.data ?? []).map((p) => mapProgramme(p as unknown as LooseRow, fieldById)),
    relatedUniversity: relRes.data ? { id: relRes.data.id, name: relRes.data.name } : null,
    isFavourite: Boolean(favRes.data), openReportCount: repRes.count ?? 0, isAdmin,
  });
}

export async function getTrainingCentreFormOptions(locale: AppLocale) {
  const session = await requireUser({ locale });
  const col = localeCol(locale);
  const [countriesRes, fieldsRes] = await Promise.all([
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }),
    session.supabase.from("study_fields").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
  ]);
  return { countries: (countriesRes.data ?? []).map((c) => mapNamedRef(c as unknown as LooseRow, col)), fields: (fieldsRes.data ?? []).map((f) => mapNamedRef(f as unknown as LooseRow, col)) };
}

export async function getTrainingCentrePickerOptions(supabase: StaffSession["supabase"], locale: AppLocale): Promise<TrainingPickerOption[]> {
  const col = localeCol(locale);
  const [countriesRes, centresRes] = await Promise.all([
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("universities").select("id, name, country_id, city").eq("kind", TRAINING_CENTER_KIND).eq("is_active", true).order("name", { ascending: true }).limit(400),
  ]);
  const cById = new Map((countriesRes.data ?? []).map((c) => [c.id, mapNamedRef(c as unknown as LooseRow, col)]));
  return (centresRes.data ?? []).map((u) => ({ id: u.id, name: u.name, countryCode: cById.get(u.country_id)?.code ?? "", countryName: cById.get(u.country_id)?.name ?? "", city: u.city }));
}

export async function getTrainingCentresCompareData(locale: AppLocale, ids: string[]) {
  const session = await requireUser({ locale });
  const validIds = [...new Set(ids.filter((id) => uuidSchema.safeParse(id).success))].slice(0, 3);
  const [selectedRaw, pickerOptions] = await Promise.all([Promise.all(validIds.map((id) => getTrainingCentreDetail(locale, id))), getTrainingCentrePickerOptions(session.supabase, locale)]);
  return { selected: selectedRaw.filter((x): x is TrainingCentreDetail => x !== null), pickerOptions };
}
