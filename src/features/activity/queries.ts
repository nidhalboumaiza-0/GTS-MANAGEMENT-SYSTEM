import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin, type StaffSession } from "@/lib/auth";
import { parseChangesMap } from "./format-activity";
import type {
  ActivityHistoryFilters,
  ActivityHistoryResult,
  ActivityLogItem,
  ActivityLookupMaps,
  ActivityStudentOption,
} from "./types";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const ACTIVITY_PAGE_SIZE = 25;

function pageWindow(filters: ActivityHistoryFilters) {
  const limit = Math.min(Math.max(filters.limit ?? ACTIVITY_PAGE_SIZE, 1), 2000);
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  return { limit, page, from: (page - 1) * limit, to: page * limit - 1 };
}

function buildFilteredLogQuery(
  supabase: StaffSession["supabase"],
  filters: ActivityHistoryFilters,
) {
  const { from, to } = pageWindow(filters);
  let query = supabase
    .from("activity_log")
    .select(
      "id, actor_id, action, entity, entity_id, student_id, changes, details, created_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (filters.actorId && filters.actorId !== "all") query = query.eq("actor_id", filters.actorId);
  if (filters.action && filters.action !== "all") {
    query = query.eq("action", filters.action);
  }
  if (filters.studentId && filters.studentId !== "all") {
    query = query.eq("student_id", filters.studentId);
  }
  if (filters.fromDate && ISO_DATE_PATTERN.test(filters.fromDate)) {
    query = query.gte("created_at", `${filters.fromDate}T00:00:00+01:00`);
  }
  if (filters.toDate && ISO_DATE_PATTERN.test(filters.toDate)) {
    query = query.lte("created_at", `${filters.toDate}T23:59:59.999+01:00`);
  }
  return query;
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function toLocaleCol(locale: AppLocale) {
  if (locale === "fr") return "name_fr";
  if (locale === "ar") return "name_ar";
  return "name_en";
}

function collectMeta(
  metaRows: Array<{ action: string; student_id: string | null; details: unknown }>,
  existingStudentMap: Map<string, string>,
): { studentOptions: ActivityStudentOption[]; availableActions: string[] } {
  const actionSet = new Set<string>();
  const studentMap = new Map<string, string>(existingStudentMap);

  for (const row of metaRows) {
    actionSet.add(row.action);
    if (!row.student_id || studentMap.has(row.student_id)) continue;
    const snap = asRecord(row.details).student_name;
    const label =
      typeof snap === "string" && snap.trim() ? snap.trim() : row.student_id;
    studentMap.set(row.student_id, label);
  }

  const studentOptions = Array.from(studentMap.entries())
    .map(([id, label]) => ({ id, label }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return { studentOptions, availableActions: Array.from(actionSet).sort() };
}

function buildLookups(
  locale: AppLocale,
  profiles: Array<{ id: string; full_name: string }>,
  countries: Array<{ id: string; name_fr: string; name_en: string; name_ar: string }>,
  levels: Array<{ id: string; name_fr: string; name_en: string; name_ar: string }>,
  studyFields: Array<{ id: string; name_fr: string; name_en: string; name_ar: string }>,
): ActivityLookupMaps {
  const col = toLocaleCol(locale);
  const staffNames: Record<string, string> = {};
  for (const p of profiles) staffNames[p.id] = p.full_name;
  const countryNames: Record<string, string> = {};
  for (const c of countries) countryNames[c.id] = c[col];
  const levelNames: Record<string, string> = {};
  for (const l of levels) levelNames[l.id] = l[col];
  const studyFieldNames: Record<string, string> = {};
  for (const f of studyFields) studyFieldNames[f.id] = f[col];
  return { staffNames, countryNames, levelNames, studyFieldNames };
}

function mapLogItems(
  rows: Array<{
    id: string;
    actor_id: string | null;
    action: string;
    entity: string;
    entity_id: string | null;
    student_id: string | null;
    changes: unknown;
    details: unknown;
    created_at: string;
  }>,
  staffNames: Record<string, string>,
  existingStudents: Map<string, string>,
): ActivityLogItem[] {
  return rows.map((row) => ({
    id: row.id,
    actor_id: row.actor_id,
    actor_name: row.actor_id ? (staffNames[row.actor_id] ?? null) : null,
    action: row.action,
    entity: row.entity,
    entity_id: row.entity_id,
    student_id: row.student_id,
    student_exists: row.student_id ? existingStudents.has(row.student_id) : false,
    changes: parseChangesMap(row.changes),
    details: asRecord(row.details),
    created_at: row.created_at,
  }));
}

function buildStaffOptions(profiles: Array<{ id: string; full_name: string }>): ActivityStudentOption[] {
  return profiles
    .map((p) => ({ id: p.id, label: p.full_name }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

async function fetchActivityQueries(
  supabase: StaffSession["supabase"],
  filters: ActivityHistoryFilters,
) {
  let metaQuery = supabase
    .from("activity_log")
    .select("action, student_id, details")
    .order("created_at", { ascending: false })
    .limit(300);
  if (filters.actorId && filters.actorId !== "all") metaQuery = metaQuery.eq("actor_id", filters.actorId);

  return Promise.all([
    buildFilteredLogQuery(supabase, filters),
    metaQuery,
    supabase.from("profiles").select("id, full_name"),
    supabase.from("countries").select("id, name_fr, name_en, name_ar"),
    supabase.from("levels").select("id, name_fr, name_en, name_ar"),
    supabase.from("study_fields").select("id, name_fr, name_en, name_ar"),
    supabase.from("students").select("id, first_name, last_name").order("first_name", { ascending: true }).limit(500),
  ]);
}

export async function getActivityHistory(
  locale: AppLocale,
  filters: ActivityHistoryFilters = {},
  mode: "page" | "action" | "api" = "page",
): Promise<ActivityHistoryResult> {
  const { supabase } = await requireAdmin({ locale, mode });
  const [logsRes, metaRes, profilesRes, countriesRes, levelsRes, studyFieldsRes, studentsRes] =
    await fetchActivityQueries(supabase, filters);

  if (logsRes.error) throw new Error(`Failed loading activity log: ${logsRes.error.message}`);

  const profiles = profilesRes.data ?? [];
  const lookups = buildLookups(locale, profiles, countriesRes.data ?? [], levelsRes.data ?? [], studyFieldsRes.data ?? []);
  const existingStudents = new Map((studentsRes.data ?? []).map((s) => [s.id, `${s.first_name} ${s.last_name}`.trim()]));
  const items = mapLogItems(logsRes.data ?? [], lookups.staffNames, existingStudents);
  const meta = collectMeta(metaRes.data ?? [], existingStudents);
  const staffOptions = buildStaffOptions(profiles);
  const { limit, page } = pageWindow(filters);
  const totalCount = logsRes.count ?? items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  return { items, totalCount, page, pageSize: limit, totalPages, lookups, staffOptions, ...meta };
}
