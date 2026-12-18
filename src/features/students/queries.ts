import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { getPassportExpiryState, getTodayInTunis } from "./passport-expiry";
import type { StudentsFilterState } from "./search-filters";
import {
  buildLookupMaps,
  buildStudentsFilterOptions,
  fetchStudentsSearchBundle,
  mapStudentSearchRow,
  resolveActiveCountry,
  runStudentsSearchRpc,
  type ListMaps,
} from "./search-queries-helpers";
import type {
  StudentCountryOption,
  StudentDetail,
  StudentFormOptions,
  StudentLevelOption,
  StudentListResult,
  StudentStaffOption,
  StudentStudyFieldOption,
} from "./types";

const PAGE_SIZE = 25;
const MISSING_FILTER_UUID = "00000000-0000-0000-0000-000000000000";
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

  const [countriesRes, levelsRes, studyFieldsRes, lastStudentRes, staffMembers, passportWarningMonths] = await Promise.all([
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    session.supabase.from("levels").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    session.supabase.from("study_fields").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    session.supabase.from("students").select("country_id").eq("created_by", session.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    isAdmin ? fetchActiveStaff(session.supabase) : Promise.resolve([]),
    fetchPassportWarningMonths(session.supabase),
  ]);

  const countries: StudentCountryOption[] = (countriesRes.data ?? []).map((c) => ({ id: c.id, code: c.code, name: c[col] }));
  const levels: StudentLevelOption[] = (levelsRes.data ?? []).map((l) => ({ id: l.id, code: l.code, name: l[col] }));
  const studyFields: StudentStudyFieldOption[] = (studyFieldsRes.data ?? []).map((f) => ({ id: f.id, code: f.code, name: f[col] }));
  const lastId = lastStudentRes.data?.country_id ?? "";
  const defaultCountryId = countries.some((c) => c.id === lastId) ? lastId : (countries[0]?.id ?? "");

  return { countries, levels, studyFields, staffMembers, defaultCountryId, todayTunis: getTodayInTunis(), passportWarningMonths, isAdmin, currentUserId: session.user.id };
}

async function fetchListReferenceBundle(supabase: StaffSession["supabase"]) {
  return Promise.all([
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("levels").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("profiles").select("id, full_name, is_active").order("full_name", { ascending: true }),
    fetchPassportWarningMonths(supabase),
  ]);
}

function resolveFilterIds(
  filters: StudentsFilterState,
  countries: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
  levels: Array<{ id: string; code: string }>,
  col: "name_fr" | "name_en" | "name_ar",
) {
  const activeCountry = resolveActiveCountry(countries, filters.countryCode, col);
  const countryId = filters.countryCode ? (activeCountry?.id ?? MISSING_FILTER_UUID) : undefined;
  const targetLevel = filters.levelCode?.toLowerCase();
  const levelMatch = targetLevel ? levels.find((l) => l.code.toLowerCase() === targetLevel) : undefined;
  return { activeCountry, countryId, levelId: targetLevel ? (levelMatch?.id ?? MISSING_FILTER_UUID) : undefined };
}

export async function getStudentsList(
  locale: AppLocale,
  filters: StudentsFilterState,
  customPageSize?: number,
  includeFilterCatalog = true,
): Promise<StudentListResult> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const page = Math.max(1, filters.page);
  const pageSize = Math.min(Math.max(customPageSize ?? PAGE_SIZE, 1), 100);
  const col = localeNameCol(locale);
  const needsLookupBeforeSearch = Boolean(filters.countryCode || filters.levelCode);

  const [bundle, warningMonths, preloadedPayload] = await Promise.all([
    fetchStudentsSearchBundle(session.supabase, includeFilterCatalog),
    fetchPassportWarningMonths(session.supabase),
    needsLookupBeforeSearch
      ? Promise.resolve(null)
      : runStudentsSearchRpc(session.supabase, { filters: { ...filters, page }, pageSize }),
  ]);
  const [countriesRes, levelsRes, , profilesRes] = bundle;
  const countries = countriesRes.data ?? [];
  const levels = levelsRes.data ?? [];
  const { activeCountry, countryId, levelId } = resolveFilterIds(filters, countries, levels, col);
  const payload =
    preloadedPayload ??
    (await runStudentsSearchRpc(session.supabase, { filters: { ...filters, page }, countryId, levelId, pageSize }));
  const maps = buildLookupMaps(countries, levels, profilesRes.data ?? [], col);
  const items = payload.items.map((r) => mapStudentSearchRow(r, maps, { warningMonths, today: getTodayInTunis(), userId: session.user.id, isAdmin }));

  return {
    items, totalCount: payload.total_count, monthCounts: payload.month_counts, page, pageSize,
    totalPages: Math.max(1, Math.ceil(payload.total_count / pageSize)), tab: filters.tab,
    filters: { ...filters, page }, filterOptions: buildStudentsFilterOptions(bundle, locale, payload.month_counts, filters.year),
    activeCountry, staffMembers: isAdmin ? maps.staffMembers : [], isAdmin, currentUserId: session.user.id,
  };
}

function assembleStudentDetail(
  s: StudentRow,
  maps: ListMaps,
  meta: { warningMonths: number; userId: string; isAdmin: boolean },
): StudentDetail {
  const country = maps.countryById.get(s.country_id);
  const level = maps.levelById.get(s.level_id);
  const isOwnStudent = s.assigned_to === meta.userId;

  return {
    id: s.id, firstName: s.first_name, lastName: s.last_name, fullName: `${s.first_name} ${s.last_name}`.trim(), nameAr: s.name_ar,
    phone: s.phone, email: s.email, applicationEmail: s.application_email, address: s.address, passportNumber: s.passport_number,
    passportExpiry: s.passport_expiry, passportExpiryState: getPassportExpiryState(s.passport_expiry, meta.warningMonths, getTodayInTunis()),
    countryId: s.country_id, countryCode: country ? country.code : "", countryName: country ? country.name : "",
    levelId: s.level_id, levelCode: level ? level.code : "", levelName: level ? level.name : "",
    desiredStudyFieldId: s.desired_study_field_id, desiredStudyFieldName: null,
    status: s.status, registeredOn: s.registered_on, note: s.note,
    assignedToId: s.assigned_to, assignedToName: maps.profileById.get(s.assigned_to) ?? "", createdByName: maps.profileById.get(s.created_by) ?? "",
    createdAt: s.created_at, updatedAt: s.updated_at, canEdit: meta.isAdmin || (isOwnStudent && s.status !== "archived"),
    canEditRegisteredOn: meta.isAdmin, isAdmin: meta.isAdmin, isOwnStudent,
    staffMembers: meta.isAdmin ? maps.staffMembers : [],
  };
}

export async function getStudentDetail(locale: AppLocale, studentId: string): Promise<StudentDetail | null> {
  const session = await requireUser({ locale });
  if (!uuidSchema.safeParse(studentId).success) return null;

  const isAdmin = session.profile.role === "admin";
  const col = localeNameCol(locale);
  const [studentRes, refBundle, studyFieldRes] = await Promise.all([
    session.supabase.from("students").select("*").eq("id", studentId).maybeSingle(),
    fetchListReferenceBundle(session.supabase),
    session.supabase.from("study_fields").select("id, name_fr, name_en, name_ar"),
  ]);

  if (studentRes.error || !studentRes.data) return null;
  const [countriesRes, levelsRes, profilesRes, warningMonths] = refBundle;
  const maps = buildLookupMaps(countriesRes.data ?? [], levelsRes.data ?? [], profilesRes.data ?? [], col);
  const studyFieldMap = new Map((studyFieldRes.data ?? []).map((f) => [f.id, f[col]]));
  const levelCodeMap = new Map((levelsRes.data ?? []).map((l) => [l.id, l.code]));
  const detail = assembleStudentDetail(studentRes.data, maps, { warningMonths, userId: session.user.id, isAdmin });
  return {
    ...detail,
    levelCode: levelCodeMap.get(studentRes.data.level_id) ?? "",
    desiredStudyFieldId: studentRes.data.desired_study_field_id,
    desiredStudyFieldName: studentRes.data.desired_study_field_id ? (studyFieldMap.get(studentRes.data.desired_study_field_id) ?? null) : null,
  };
}
