import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { parseChangesMap } from "./format-activity";
import type {
  ActivityHistoryFilters,
  ActivityHistoryResult,
  ActivityLogItem,
  ActivityLookupMaps,
  ActivityStudentOption,
} from "./types";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Tunisia (Africa/Tunis) is permanently UTC+01:00 (no DST).
 * Convert local YYYY-MM-DD boundary to an explicit offset ISO timestamp.
 */
function toTunisStartIso(dateStr: string): string {
  return `${dateStr}T00:00:00+01:00`;
}

function toTunisEndIso(dateStr: string): string {
  return `${dateStr}T23:59:59.999+01:00`;
}

export async function getActivityHistory(
  locale: AppLocale,
  filters: ActivityHistoryFilters = {},
): Promise<ActivityHistoryResult> {
  const session = await requireAdmin({ locale });
  const supabase = session.supabase;

  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);

  let query = supabase
    .from("activity_log")
    .select(
      "id, actor_id, action, entity, entity_id, student_id, changes, details, created_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (filters.actorId) {
    query = query.eq("actor_id", filters.actorId);
  }
  if (filters.action && filters.action !== "all") {
    query = query.eq("action", filters.action);
  }
  if (filters.studentId && filters.studentId !== "all") {
    query = query.eq("student_id", filters.studentId);
  }
  if (filters.fromDate && ISO_DATE_PATTERN.test(filters.fromDate)) {
    query = query.gte("created_at", toTunisStartIso(filters.fromDate));
  }
  if (filters.toDate && ISO_DATE_PATTERN.test(filters.toDate)) {
    query = query.lte("created_at", toTunisEndIso(filters.toDate));
  }

  // Also gather distinct actions and student references for this actor's filter dropdowns
  let metaQuery = supabase
    .from("activity_log")
    .select("action, student_id, details")
    .order("created_at", { ascending: false })
    .limit(300);

  if (filters.actorId) {
    metaQuery = metaQuery.eq("actor_id", filters.actorId);
  }

  const [
    logsRes,
    metaRes,
    profilesRes,
    countriesRes,
    levelsRes,
    studentsRes,
  ] = await Promise.all([
    query,
    metaQuery,
    supabase.from("profiles").select("id, full_name"),
    supabase.from("countries").select("id, name_fr, name_en, name_ar"),
    supabase.from("levels").select("id, name_fr, name_en, name_ar"),
    supabase
      .from("students")
      .select("id, first_name, last_name")
      .order("first_name", { ascending: true })
      .limit(500),
  ]);

  if (logsRes.error) {
    throw new Error(`Failed loading activity log: ${logsRes.error.message}`);
  }

  const nameCol =
    locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";

  const staffNames: Record<string, string> = {};
  for (const p of profilesRes.data ?? []) {
    staffNames[p.id] = p.full_name;
  }

  const countryNames: Record<string, string> = {};
  for (const c of countriesRes.data ?? []) {
    countryNames[c.id] = c[nameCol];
  }

  const levelNames: Record<string, string> = {};
  for (const l of levelsRes.data ?? []) {
    levelNames[l.id] = l[nameCol];
  }

  const existingStudentMap = new Map<string, string>();
  for (const s of studentsRes.data ?? []) {
    existingStudentMap.set(s.id, `${s.first_name} ${s.last_name}`.trim());
  }

  const actionSet = new Set<string>();
  const studentMap = new Map<string, string>();

  for (const [id, label] of existingStudentMap.entries()) {
    studentMap.set(id, label);
  }

  for (const m of metaRes.data ?? []) {
    actionSet.add(m.action);
    if (m.student_id && !studentMap.has(m.student_id)) {
      const details =
        m.details && typeof m.details === "object" && !Array.isArray(m.details)
          ? (m.details as Record<string, unknown>)
          : {};
      const snap =
        typeof details.student_name === "string" && details.student_name.trim()
          ? details.student_name.trim()
          : m.student_id;
      studentMap.set(m.student_id, snap);
    }
  }

  const items: ActivityLogItem[] = (logsRes.data ?? []).map((row) => {
    const details =
      row.details &&
      typeof row.details === "object" &&
      !Array.isArray(row.details)
        ? (row.details as Record<string, unknown>)
        : {};

    return {
      id: row.id,
      actor_id: row.actor_id,
      actor_name: row.actor_id ? (staffNames[row.actor_id] ?? null) : null,
      action: row.action,
      entity: row.entity,
      entity_id: row.entity_id,
      student_id: row.student_id,
      student_exists: row.student_id
        ? existingStudentMap.has(row.student_id)
        : false,
      changes: parseChangesMap(row.changes),
      details,
      created_at: row.created_at,
    };
  });

  const studentOptions: ActivityStudentOption[] = Array.from(
    studentMap.entries(),
  )
    .map(([id, label]) => ({ id, label }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const lookups: ActivityLookupMaps = {
    staffNames,
    countryNames,
    levelNames,
  };

  return {
    items,
    totalCount: logsRes.count ?? items.length,
    studentOptions,
    availableActions: Array.from(actionSet).sort(),
    lookups,
  };
}
