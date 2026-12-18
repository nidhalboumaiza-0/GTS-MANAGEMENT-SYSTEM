import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin, requireUser } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { getInboxConfigStatus, readRetentionMonthsSetting } from "./sync";
import type {
  AdminEmailsQueueBundle,
  EmailAttachmentMeta,
  EmailListItem,
  InboxConfigStatus,
  StudentEmailsBundle,
  SyncRunRecord,
} from "./types";

const PAGE_SIZE = 20;

function buildPaginationRange(page: number, pageSize: number) {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.trunc(page) : 1;
  const from = (safePage - 1) * pageSize;
  return { page: safePage, from, to: from + pageSize - 1 };
}

function parseAttachments(raw: unknown): EmailAttachmentMeta[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((a) => ({
      name: typeof a.name === "string" ? a.name : "attachment",
      contentType: typeof a.contentType === "string" ? a.contentType : "application/octet-stream",
      size: typeof a.size === "number" ? a.size : 0,
      part: typeof a.part === "string" ? a.part : "att-1",
    }));
}

async function resolveUniversityNamesByApplication(
  supabase: SupabaseClient<Database>,
  appIds: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (appIds.length === 0) return map;
  const { data } = await supabase
    .from("applications")
    .select("id, universities(name)")
    .in("id", appIds);
  for (const row of data ?? []) {
    const uni = row.universities as { name?: string } | null;
    if (uni?.name) map.set(row.id, uni.name);
  }
  return map;
}

export async function getStudentUnreadEmailCount(
  supabase: SupabaseClient<Database>,
  studentId: string,
): Promise<number> {
  const { data } = await supabase
    .from("emails")
    .select("id, email_reads(id)")
    .eq("student_id", studentId)
    .eq("is_restricted", false);
  if (!data) return 0;
  return data.filter((r) => !Array.isArray(r.email_reads) || r.email_reads.length === 0).length;
}

export async function getStudentEmailsData(
  locale: AppLocale,
  studentId: string,
  page = 1,
): Promise<StudentEmailsBundle> {
  const session = await requireUser({ locale });
  const range = buildPaginationRange(page, PAGE_SIZE);

  const [listRes, unreadCount] = await Promise.all([
    session.supabase
      .from("emails")
      .select(
        "id, imap_uid, student_id, application_id, matched_by, sender, sender_name, subject, received_at, body_text, body_pruned_at, attachments, is_restricted, email_reads(id)",
        { count: "exact" },
      )
      .eq("student_id", studentId)
      .eq("is_restricted", false)
      .order("received_at", { ascending: false })
      .range(range.from, range.to),
    getStudentUnreadEmailCount(session.supabase, studentId),
  ]);

  const rows = listRes.data ?? [];
  const appIds = [...new Set(rows.map((r) => r.application_id).filter((v): v is string => Boolean(v)))];
  const uniMap = await resolveUniversityNamesByApplication(session.supabase, appIds);

  const items: EmailListItem[] = rows.map((r) => ({
    id: r.id,
    imapUid: r.imap_uid,
    studentId: r.student_id,
    studentName: null,
    applicationId: r.application_id,
    universityName: r.application_id ? (uniMap.get(r.application_id) ?? null) : null,
    matchedBy: r.matched_by,
    sender: r.sender,
    senderName: r.sender_name,
    subject: r.subject,
    receivedAt: r.received_at,
    bodyText: r.body_text,
    bodyPrunedAt: r.body_pruned_at,
    attachments: parseAttachments(r.attachments),
    isRestricted: r.is_restricted,
    isRead: Array.isArray(r.email_reads) && r.email_reads.length > 0,
  }));

  return { items, total: listRes.count ?? 0, unreadCount, page: range.page, pageSize: PAGE_SIZE };
}

function mapQueueRow(r: Record<string, unknown>, readIds: Set<string>): EmailListItem {
  const id = String(r.id);
  return {
    id,
    imapUid: typeof r.imap_uid === "number" ? r.imap_uid : null,
    studentId: typeof r.student_id === "string" ? r.student_id : null,
    studentName: null,
    applicationId: typeof r.application_id === "string" ? r.application_id : null,
    universityName: null,
    matchedBy: typeof r.matched_by === "string" ? r.matched_by : null,
    sender: String(r.sender ?? ""),
    senderName: typeof r.sender_name === "string" ? r.sender_name : null,
    subject: String(r.subject ?? ""),
    receivedAt: String(r.received_at ?? ""),
    bodyText: typeof r.body_text === "string" ? r.body_text : null,
    bodyPrunedAt: typeof r.body_pruned_at === "string" ? r.body_pruned_at : null,
    attachments: parseAttachments(r.attachments),
    isRestricted: Boolean(r.is_restricted),
    isRead: readIds.has(id),
  };
}

export async function getAdminEmailsQueueData(
  locale: AppLocale,
  unmatchedPage = 1,
  restrictedPage = 1,
): Promise<AdminEmailsQueueBundle> {
  const session = await requireAdmin({ locale });
  const uRange = buildPaginationRange(unmatchedPage, PAGE_SIZE);
  const rRange = buildPaginationRange(restrictedPage, PAGE_SIZE);

  const [uRes, rRes, readsRes] = await Promise.all([
    session.supabase
      .from("emails")
      .select("*", { count: "exact" })
      .is("student_id", null)
      .eq("is_restricted", false)
      .order("received_at", { ascending: false })
      .range(uRange.from, uRange.to),
    session.supabase
      .from("emails")
      .select("*", { count: "exact" })
      .eq("is_restricted", true)
      .order("received_at", { ascending: false })
      .range(rRange.from, rRange.to),
    session.supabase.from("email_reads").select("email_id").eq("user_id", session.user.id),
  ]);

  const readIds = new Set((readsRes.data ?? []).map((x) => x.email_id));
  return {
    unmatched: (uRes.data ?? []).map((r) => mapQueueRow(r as unknown as Record<string, unknown>, readIds)),
    restricted: (rRes.data ?? []).map((r) => mapQueueRow(r as unknown as Record<string, unknown>, readIds)),
    unmatchedTotal: uRes.count ?? 0,
    restrictedTotal: rRes.count ?? 0,
    unmatchedPage: uRange.page,
    restrictedPage: rRange.page,
    pageSize: PAGE_SIZE,
  };
}

export async function getAdminInboxSyncData(locale: AppLocale): Promise<{
  status: InboxConfigStatus;
  runs: SyncRunRecord[];
}> {
  const session = await requireAdmin({ locale });
  const [retentionMonths, runsRes] = await Promise.all([
    readRetentionMonthsSetting(session.supabase),
    session.supabase
      .from("sync_runs")
      .select("*, profiles(full_name)")
      .order("started_at", { ascending: false })
      .limit(20),
  ]);

  const runs: SyncRunRecord[] = (runsRes.data ?? []).map((r) => {
    const profile = r.profiles as { full_name?: string } | null;
    return {
      id: r.id,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      uidValidity: r.uid_validity !== null ? String(r.uid_validity) : null,
      lastUid: r.last_uid,
      fetched: r.fetched,
      matched: r.matched,
      unmatched: r.unmatched,
      restricted: r.restricted,
      summarised: r.summarised,
      failed: r.failed,
      pruned: r.pruned,
      status: r.status as SyncRunRecord["status"],
      error: r.error,
      triggeredByName: profile?.full_name ?? null,
    };
  });

  return { status: getInboxConfigStatus(retentionMonths), runs };
}
