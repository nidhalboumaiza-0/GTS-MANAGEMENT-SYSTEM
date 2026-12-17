import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { getPassportExpiryState, getTodayInTunis } from "./passport-expiry";
import type {
  StudentChecklistItem,
  StudentCountryOption,
  StudentDetail,
  StudentFormOptions,
  StudentLevelOption,
  StudentListItem,
  StudentListResult,
  StudentStaffOption,
} from "./types";

const PAGE_SIZE = 20;
const uuidSchema = z.string().uuid();
type StudentRow = Database["public"]["Tables"]["students"]["Row"];

function localeNameCol(locale: AppLocale) {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

async function fetchPassportWarningMonths(supabase: StaffSession["supabase"]): Promise<number> {
  const { data } = await supabase.from("app_settings").select("value").eq("key", "passport_expiry_warning_months").maybeSingle();
  const raw = data?.value;
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  const parsed = typeof raw === "string" ? Number.parseInt(raw, 10) : 0;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 6;
}

async function fetchActiveStaff(supabase: StaffSession["supabase"]): Promise<StudentStaffOption[]> {
  const { data } = await supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name", { ascending: true });
  return (data ?? []).map((p) => ({ id: p.id, fullName: p.full_name }));
}

export async function getStudentFormOptions(locale: AppLocale): Promise<StudentFormOptions> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const col = localeNameCol(locale);

  const [countriesRes, levelsRes, lastStudentRes, staffMembers, passportWarningMonths] = await Promise.all([
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    session.supabase.from("levels").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    session.supabase.from("students").select("country_id").eq("created_by", session.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    isAdmin ? fetchActiveStaff(session.supabase) : Promise.resolve([]),
    fetchPassportWarningMonths(session.supabase),
  ]);

  const countries: StudentCountryOption[] = (countriesRes.data ?? []).map((c) => ({ id: c.id, code: c.code, name: c[col] }));
  const levels: StudentLevelOption[] = (levelsRes.data ?? []).map((l) => ({ id: l.id, code: l.code, name: l[col] }));
  const lastId = lastStudentRes.data?.country_id ?? "";
  const defaultCountryId = countries.some((c) => c.id === lastId) ? lastId : (countries[0]?.id ?? "");

  return { countries, levels, staffMembers, defaultCountryId, todayTunis: getTodayInTunis(), passportWarningMonths, isAdmin, currentUserId: session.user.id };
}

function buildDocProgressMap(rows: Array<{ student_id: string; is_required: boolean; status: string }>) {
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

function buildLookupMaps(
  countries: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
  levels: Array<{ id: string; name_fr: string; name_en: string; name_ar: string }>,
  profiles: Array<{ id: string; full_name: string; is_active: boolean }>,
  col: "name_fr" | "name_en" | "name_ar",
) {
  return {
    countryById: new Map(countries.map((c) => [c.id, { code: c.code, name: c[col] }])),
    levelById: new Map(levels.map((l) => [l.id, l[col]])),
    profileById: new Map(profiles.map((p) => [p.id, p.full_name])),
    staffMembers: profiles.filter((p) => p.is_active).map((p) => ({ id: p.id, fullName: p.full_name })),
  };
}

type ListMaps = ReturnType<typeof buildLookupMaps>;

function mapListItem(
  r: Pick<StudentRow, "id" | "first_name" | "last_name" | "name_ar" | "country_id" | "level_id" | "assigned_to" | "registered_on" | "status" | "passport_expiry">,
  progressMap: Map<string, { required: number; validated: number }>,
  maps: ListMaps,
  meta: { warningMonths: number; today: string; userId: string; isAdmin: boolean },
): StudentListItem {
  const country = maps.countryById.get(r.country_id);
  const progress = progressMap.get(r.id);
  return {
    id: r.id,
    firstName: r.first_name,
    lastName: r.last_name,
    fullName: `${r.first_name} ${r.last_name}`.trim(),
    nameAr: r.name_ar,
    countryCode: country ? country.code : "",
    countryName: country ? country.name : "",
    levelName: maps.levelById.get(r.level_id) ?? "",
    assignedToId: r.assigned_to,
    assignedToName: maps.profileById.get(r.assigned_to) ?? "",
    registeredOn: r.registered_on,
    status: r.status,
    validatedCount: progress ? progress.validated : 0,
    requiredCount: progress ? progress.required : 0,
    passportExpiry: r.passport_expiry,
    passportExpiryState: getPassportExpiryState(r.passport_expiry, meta.warningMonths, meta.today),
    canEdit: meta.isAdmin || (r.assigned_to === meta.userId && r.status !== "archived"),
  };
}

async function fetchListReferenceBundle(supabase: StaffSession["supabase"]) {
  return Promise.all([
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("levels").select("id, name_fr, name_en, name_ar"),
    supabase.from("profiles").select("id, full_name, is_active").order("full_name", { ascending: true }),
    fetchPassportWarningMonths(supabase),
  ]);
}

function resolveActiveCountry(
  countries: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
  countryCode: string | undefined,
  col: "name_fr" | "name_en" | "name_ar",
): StudentCountryOption | null {
  const code = (countryCode ?? "").trim().toLowerCase();
  if (!code) return null;
  const matched = countries.find((c) => c.code.toLowerCase() === code);
  return matched ? { id: matched.id, code: matched.code, name: matched[col] } : null;
}

async function queryStudentsPage(
  supabase: StaffSession["supabase"],
  opts: { userId: string; tab: "all" | "mine"; countryId?: string; page: number },
) {
  let query = supabase
    .from("students")
    .select("id, first_name, last_name, name_ar, country_id, level_id, assigned_to, registered_on, status, passport_expiry", { count: "exact" })
    .order("registered_on", { ascending: false })
    .order("created_at", { ascending: false })
    .range((opts.page - 1) * PAGE_SIZE, opts.page * PAGE_SIZE - 1);
  if (opts.tab === "mine") query = query.eq("assigned_to", opts.userId);
  if (opts.countryId) query = query.eq("country_id", opts.countryId);

  const { data, count, error } = await query;
  if (error) throw new Error(`Failed loading students: ${error.message}`);
  const rows = data ?? [];
  const ids = rows.map((s) => s.id);
  const docsRes = ids.length ? await supabase.from("student_documents").select("student_id, is_required, status").in("student_id", ids) : { data: [] };
  return { rows, count, docs: docsRes.data ?? [] };
}

export async function getStudentsList(
  locale: AppLocale,
  params: { tab?: "all" | "mine"; countryCode?: string; page?: number },
): Promise<StudentListResult> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const tab = params.tab === "mine" ? "mine" : "all";
  const page = Math.max(1, params.page ?? 1);
  const col = localeNameCol(locale);

  const [countriesRes, levelsRes, profilesRes, warningMonths] = await fetchListReferenceBundle(session.supabase);
  const countries = countriesRes.data ?? [];
  const activeCountry = resolveActiveCountry(countries, params.countryCode, col);
  const pageRes = await queryStudentsPage(session.supabase, { userId: session.user.id, tab, countryId: activeCountry?.id, page });

  const progressMap = buildDocProgressMap(pageRes.docs);
  const maps = buildLookupMaps(countries, levelsRes.data ?? [], profilesRes.data ?? [], col);
  const items = pageRes.rows.map((r) => mapListItem(r, progressMap, maps, { warningMonths, today: getTodayInTunis(), userId: session.user.id, isAdmin }));
  const totalCount = pageRes.count ?? items.length;

  return { items, totalCount, page, pageSize: PAGE_SIZE, totalPages: Math.max(1, Math.ceil(totalCount / PAGE_SIZE)), tab, activeCountry, staffMembers: isAdmin ? maps.staffMembers : [], isAdmin, currentUserId: session.user.id };
}

function buildChecklistItems(
  docs: Array<{ id: string; document_type_id: string; is_required: boolean; needs_translation: boolean; status: StudentChecklistItem["status"]; rejection_reason: string | null }>,
  docTypes: Array<{ id: string; name_fr: string; name_en: string; name_ar: string; sort_order: number }>,
  col: "name_fr" | "name_en" | "name_ar",
): StudentChecklistItem[] {
  const map = new Map(docTypes.map((dt) => [dt.id, dt]));
  return docs
    .map((d) => ({ id: d.id, documentTypeId: d.document_type_id, documentName: map.get(d.document_type_id)?.[col] ?? "", sortOrder: map.get(d.document_type_id)?.sort_order ?? 0, isRequired: d.is_required, needsTranslation: d.needs_translation, status: d.status, rejectionReason: d.rejection_reason }))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ sortOrder: _order, ...item }) => { void _order; return item; });
}

function assembleStudentDetail(
  s: StudentRow,
  checklist: StudentChecklistItem[],
  maps: ListMaps,
  meta: { warningMonths: number; userId: string; isAdmin: boolean },
): StudentDetail {
  const country = maps.countryById.get(s.country_id);
  const requiredDocs = checklist.filter((i) => i.isRequired);
  const isOwnStudent = s.assigned_to === meta.userId;

  return {
    id: s.id, firstName: s.first_name, lastName: s.last_name, fullName: `${s.first_name} ${s.last_name}`.trim(), nameAr: s.name_ar,
    phone: s.phone, email: s.email, applicationEmail: s.application_email, address: s.address, passportNumber: s.passport_number,
    passportExpiry: s.passport_expiry, passportExpiryState: getPassportExpiryState(s.passport_expiry, meta.warningMonths, getTodayInTunis()),
    countryId: s.country_id, countryCode: country ? country.code : "", countryName: country ? country.name : "",
    levelId: s.level_id, levelName: maps.levelById.get(s.level_id) ?? "", status: s.status, registeredOn: s.registered_on, note: s.note,
    assignedToId: s.assigned_to, assignedToName: maps.profileById.get(s.assigned_to) ?? "", createdByName: maps.profileById.get(s.created_by) ?? "",
    createdAt: s.created_at, updatedAt: s.updated_at, canEdit: meta.isAdmin || (isOwnStudent && s.status !== "archived"),
    canEditRegisteredOn: meta.isAdmin, isAdmin: meta.isAdmin, isOwnStudent, checklist, requiredCount: requiredDocs.length,
    validatedCount: requiredDocs.filter((i) => i.status === "validated").length,
    staffMembers: meta.isAdmin ? maps.staffMembers : [],
  };
}

export async function getStudentDetail(locale: AppLocale, studentId: string): Promise<StudentDetail | null> {
  const session = await requireUser({ locale });
  if (!uuidSchema.safeParse(studentId).success) return null;

  const isAdmin = session.profile.role === "admin";
  const col = localeNameCol(locale);
  const [studentRes, docsRes, docTypesRes, refBundle] = await Promise.all([
    session.supabase.from("students").select("*").eq("id", studentId).maybeSingle(),
    session.supabase.from("student_documents").select("id, document_type_id, is_required, needs_translation, status, rejection_reason").eq("student_id", studentId),
    session.supabase.from("document_types").select("id, name_fr, name_en, name_ar, sort_order").order("sort_order", { ascending: true }),
    fetchListReferenceBundle(session.supabase),
  ]);

  if (studentRes.error || !studentRes.data) return null;
  const [countriesRes, levelsRes, profilesRes, warningMonths] = refBundle;
  const checklist = buildChecklistItems(docsRes.data ?? [], docTypesRes.data ?? [], col);
  const maps = buildLookupMaps(countriesRes.data ?? [], levelsRes.data ?? [], profilesRes.data ?? [], col);
  return assembleStudentDetail(studentRes.data, checklist, maps, { warningMonths, userId: session.user.id, isAdmin });
}
