import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import type {
  CatalogSuggestionEntityType,
  CatalogSuggestionItem,
  CatalogSuggestionSourceEmail,
  CatalogSuggestionStatus,
} from "./catalog-types";

const PAGE_SIZE = 20;

export async function getCatalogUpdatesCount(supabase: StaffSession["supabase"]): Promise<number> {
  const { count } = await supabase
    .from("catalog_suggestions")
    .select("id", { count: "exact", head: true })
    .in("status", ["pending", "conflict"]);
  return count ?? 0;
}

export async function getPendingSuggestionsCountByEntity(
  supabase: StaffSession["supabase"],
  entityType: CatalogSuggestionEntityType,
  entityIds: string[],
): Promise<Record<string, number>> {
  if (entityIds.length === 0) return {};
  const { data } = await supabase
    .from("catalog_suggestions")
    .select("entity_id")
    .eq("entity_type", entityType)
    .in("status", ["pending", "conflict"])
    .in("entity_id", entityIds);

  const counts: Record<string, number> = {};
  for (const r of data ?? []) counts[r.entity_id] = (counts[r.entity_id] ?? 0) + 1;
  return counts;
}

export async function getUniversityPendingSuggestionsCount(
  supabase: StaffSession["supabase"],
  universityId: string,
  programIds: string[],
): Promise<number> {
  const [uniCountRes, progCountRes] = await Promise.all([
    supabase
      .from("catalog_suggestions")
      .select("id", { count: "exact", head: true })
      .eq("entity_type", "university")
      .eq("entity_id", universityId)
      .in("status", ["pending", "conflict"]),
    programIds.length > 0
      ? supabase
          .from("catalog_suggestions")
          .select("id", { count: "exact", head: true })
          .eq("entity_type", "program")
          .in("entity_id", programIds)
          .in("status", ["pending", "conflict"])
      : Promise.resolve({ count: 0 }),
  ]);
  return (uniCountRes.count ?? 0) + (progCountRes.count ?? 0);
}

interface EntityMeta {
  name: string;
  href: string | null;
}

function putMeta(map: Map<string, EntityMeta>, key: string, name: string, href: string) {
  map.set(key, { name, href });
}

async function fetchEntityMetaRows(
  supabase: StaffSession["supabase"],
  rows: Array<{ entity_type: string; entity_id: string }>,
) {
  const pick = (type: CatalogSuggestionEntityType) => rows.filter((r) => r.entity_type === type).map((r) => r.entity_id);
  const [uIds, pIds, sIds, vIds] = [pick("university"), pick("program"), pick("scholarship"), pick("visa_rule")];
  const [uniRes, progRes, schRes, visaRes] = await Promise.all([
    uIds.length > 0 ? supabase.from("universities").select("id, name").in("id", uIds) : Promise.resolve({ data: [] }),
    pIds.length > 0 ? supabase.from("university_programs").select("id, name, university_id, universities(name)").in("id", pIds) : Promise.resolve({ data: [] }),
    sIds.length > 0 ? supabase.from("scholarships").select("id, name, countries(code)").in("id", sIds) : Promise.resolve({ data: [] }),
    vIds.length > 0 ? supabase.from("visa_types").select("id, visa_name, visa_type, countries(code)").in("id", vIds) : Promise.resolve({ data: [] }),
  ]);
  return { unis: uniRes.data ?? [], progs: progRes.data ?? [], schs: schRes.data ?? [], visas: visaRes.data ?? [] };
}

async function resolveEntitiesMeta(
  supabase: StaffSession["supabase"],
  rows: Array<{ entity_type: string; entity_id: string }>,
): Promise<Map<string, EntityMeta>> {
  const { unis, progs, schs, visas } = await fetchEntityMetaRows(supabase, rows);
  const map = new Map<string, EntityMeta>();
  for (const u of unis) putMeta(map, `university:${u.id}`, u.name, `/universities/${u.id}`);
  for (const p of progs) {
    const uName = (p.universities as { name?: string } | null)?.name;
    putMeta(map, `program:${p.id}`, uName ? `${uName} — ${p.name}` : p.name, `/universities/${p.university_id}`);
  }
  for (const s of schs) {
    const code = (s.countries as { code?: string } | null)?.code;
    putMeta(map, `scholarship:${s.id}`, s.name, code ? `/universities/country/${code}?tab=scholarships` : "/universities");
  }
  for (const v of visas) {
    const code = (v.countries as { code?: string } | null)?.code;
    putMeta(map, `visa_rule:${v.id}`, v.visa_name || v.visa_type, code ? `/universities/country/${code}/visa` : "/universities");
  }
  return map;
}

async function fetchSuggestionLookups(
  supabase: StaffSession["supabase"],
  rows: Array<{ entity_type: string; entity_id: string; source_email_ids: string[]; decided_by: string | null }>,
) {
  const emailIds = [...new Set(rows.flatMap((r) => r.source_email_ids ?? []))];
  const deciderIds = [...new Set(rows.map((r) => r.decided_by).filter((v): v is string => Boolean(v)))];
  const [entityMetaMap, emailsRes, decidersRes] = await Promise.all([
    resolveEntitiesMeta(supabase, rows),
    emailIds.length > 0
      ? supabase.from("emails").select("id, student_id, subject, received_at").in("id", emailIds)
      : Promise.resolve({ data: [] }),
    deciderIds.length > 0 ? supabase.from("profiles").select("id, full_name").in("id", deciderIds) : Promise.resolve({ data: [] }),
  ]);
  const emailMap = new Map<string, CatalogSuggestionSourceEmail>(
    (emailsRes.data ?? []).map((e) => [e.id, { id: e.id, studentId: e.student_id, subject: e.subject, receivedAt: e.received_at }]),
  );
  const deciderMap = new Map((decidersRes.data ?? []).map((p) => [p.id, p.full_name]));
  return { entityMetaMap, emailMap, deciderMap };
}

export async function getCatalogUpdatesList(
  locale: AppLocale,
  statusFilter: "open" | CatalogSuggestionStatus | "all",
  page: number,
): Promise<{
  items: CatalogSuggestionItem[];
  total: number;
  page: number;
  pageSize: number;
  isAdmin: boolean;
}> {
  const session = await requireUser({ locale });
  const safePage = Math.max(1, page);
  const from = (safePage - 1) * PAGE_SIZE;

  let query = session.supabase.from("catalog_suggestions").select("id, entity_type, entity_id, field, old_value, new_value, status, times_seen, source_email_ids, decided_by, decided_at, created_at", { count: "exact" }).order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  if (statusFilter === "open") query = query.in("status", ["pending", "conflict"]);
  else if (statusFilter !== "all") query = query.eq("status", statusFilter);

  const { data: rows, count } = await query;
  const isAdmin = session.profile.role === "admin";
  if (!rows || rows.length === 0) return { items: [], total: count ?? 0, page: safePage, pageSize: PAGE_SIZE, isAdmin };

  const { entityMetaMap, emailMap, deciderMap } = await fetchSuggestionLookups(session.supabase, rows);
  const items: CatalogSuggestionItem[] = rows.map((r) => {
    const meta = entityMetaMap.get(`${r.entity_type}:${r.entity_id}`);
    return {
      id: r.id,
      entityType: r.entity_type as CatalogSuggestionEntityType,
      entityId: r.entity_id,
      entityName: meta?.name ?? "",
      entityHref: meta?.href ?? null,
      entityDeleted: !meta,
      field: r.field,
      oldValue: r.old_value,
      newValue: r.new_value,
      status: r.status as CatalogSuggestionStatus,
      timesSeen: r.times_seen,
      sourceEmails: (r.source_email_ids ?? []).map((id) => emailMap.get(id)).filter((e): e is CatalogSuggestionSourceEmail => Boolean(e)),
      decidedByName: r.decided_by ? (deciderMap.get(r.decided_by) ?? null) : null,
      decidedAt: r.decided_at,
      createdAt: r.created_at,
    };
  });
  return { items, total: count ?? 0, page: safePage, pageSize: PAGE_SIZE, isAdmin };
}
