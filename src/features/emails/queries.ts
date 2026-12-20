import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin, requireUser } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import {
  asNullableNum,
  asNullableStr,
  parseAttachmentsList,
  parseProposedChanges,
} from "./queries-to-check";
import { getInboxConfigStatus, readRetentionMonthsSetting } from "./sync";
import type {
  AdminEmailsQueueBundle,
  EmailAiChangeItem,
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

async function resolveUniversityNamesByApplication(supabase: SupabaseClient<Database>, appIds: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (appIds.length === 0) return map;
  const { data } = await supabase.from("applications").select("id, universities!applications_university_id_fkey(name)").in("id", appIds);
  for (const row of data ?? []) {
    const uni = row.universities as { name?: string } | null;
    if (uni?.name) map.set(row.id, uni.name);
  }
  return map;
}

function groupEmailChanges(rows: Array<Database["public"]["Tables"]["email_ai_changes"]["Row"]>) {
  const map = new Map<string, EmailAiChangeItem[]>();
  for (const c of rows) {
    const arr = map.get(c.email_id) ?? [];
    arr.push({
      id: c.id,
      emailId: c.email_id,
      studentId: c.student_id,
      entity: c.entity as EmailAiChangeItem["entity"],
      entityId: c.entity_id,
      field: c.field,
      beforeValue: c.before_value,
      afterValue: c.after_value,
      confidence: Number(c.confidence),
      model: c.model,
      appliedBy: c.applied_by as "ai" | "staff",
      appliedAt: c.applied_at,
      undoneAt: c.undone_at,
      undoneByName: null,
    });
    map.set(c.email_id, arr);
  }
  return map;
}

function mapStudentEmailItem(
  r: Record<string, unknown>,
  uniMap: Map<string, string>,
  changesByEmail: Map<string, EmailAiChangeItem[]>,
): EmailListItem {
  const id = String(r.id);
  const appId = asNullableStr(r.application_id);
  const reads = r.email_reads;
  return {
    id,
    imapUid: typeof r.imap_uid === "number" ? r.imap_uid : null,
    studentId: asNullableStr(r.student_id),
    studentName: null,
    applicationId: appId,
    universityName: appId ? (uniMap.get(appId) ?? null) : null,
    matchedBy: asNullableStr(r.matched_by),
    sender: String(r.sender ?? ""),
    senderName: asNullableStr(r.sender_name),
    subject: String(r.subject ?? ""),
    receivedAt: String(r.received_at ?? ""),
    bodyText: asNullableStr(r.body_text),
    bodyPrunedAt: asNullableStr(r.body_pruned_at),
    attachments: parseAttachmentsList(r.attachments),
    isRestricted: Boolean(r.is_restricted),
    isRead: Array.isArray(reads) && reads.length > 0,
    summary: asNullableStr(r.summary),
    category: asNullableStr(r.category),
    deadline: asNullableStr(r.deadline),
    urgency: asNullableStr(r.urgency),
    importance: asNullableNum(r.importance),
    importanceReason: asNullableStr(r.importance_reason),
    aiMatchStatus: asNullableStr(r.ai_match_status),
    confidence: asNullableNum(r.confidence),
    modelUsed: asNullableStr(r.model_used),
    reviewStatus: asNullableStr(r.review_status),
    aiStatus: asNullableStr(r.ai_status),
    lastError: asNullableStr(r.last_error),
    dismissReason: asNullableStr(r.dismiss_reason),
    proposedChanges: parseProposedChanges(r.proposed_changes),
    aiChanges: changesByEmail.get(id) ?? [],
    aiAttachmentMeta: (r.ai_attachment_meta as EmailListItem["aiAttachmentMeta"]) ?? null,
  };
}

export async function getStudentUnreadEmailCount(supabase: SupabaseClient<Database>, studentId: string): Promise<number> {
  const { data } = await supabase.from("emails").select("id, email_reads(id)").eq("student_id", studentId).eq("is_restricted", false);
  if (!data) return 0;
  return data.filter((r) => !Array.isArray(r.email_reads) || r.email_reads.length === 0).length;
}

export async function getStudentEmailsData(locale: AppLocale, studentId: string, page = 1): Promise<StudentEmailsBundle> {
  const session = await requireUser({ locale });
  const range = buildPaginationRange(page, PAGE_SIZE);
  const cols =
    "id, imap_uid, student_id, application_id, matched_by, sender, sender_name, subject, received_at, body_text, body_pruned_at, attachments, is_restricted, summary, category, deadline, urgency, importance, importance_reason, ai_match_status, confidence, model_used, review_status, ai_status, last_error, dismiss_reason, proposed_changes, ai_attachment_meta, email_reads(id)";

  const [listRes, unreadCount, changesRes] = await Promise.all([
    session.supabase.from("emails").select(cols, { count: "exact" }).eq("student_id", studentId).eq("is_restricted", false).order("received_at", { ascending: false }).range(range.from, range.to),
    getStudentUnreadEmailCount(session.supabase, studentId),
    session.supabase.from("email_ai_changes").select("*").eq("student_id", studentId).order("applied_at", { ascending: false }),
  ]);

  const rows = listRes.data ?? [];
  const appIds = [...new Set(rows.map((r) => r.application_id).filter((v): v is string => Boolean(v)))];
  const uniMap = await resolveUniversityNamesByApplication(session.supabase, appIds);
  const changesByEmail = groupEmailChanges(changesRes.data ?? []);
  const items = rows.map((r) => mapStudentEmailItem(r as unknown as Record<string, unknown>, uniMap, changesByEmail));

  return { items, total: listRes.count ?? 0, unreadCount, page: range.page, pageSize: PAGE_SIZE };
}

function mapQueueRow(r: Record<string, unknown>, readIds: Set<string>): EmailListItem {
  const id = String(r.id);
  return {
    id,
    imapUid: typeof r.imap_uid === "number" ? r.imap_uid : null,
    studentId: asNullableStr(r.student_id),
    studentName: null,
    applicationId: asNullableStr(r.application_id),
    universityName: null,
    matchedBy: asNullableStr(r.matched_by),
    sender: String(r.sender ?? ""),
    senderName: asNullableStr(r.sender_name),
    subject: String(r.subject ?? ""),
    receivedAt: String(r.received_at ?? ""),
    bodyText: asNullableStr(r.body_text),
    bodyPrunedAt: asNullableStr(r.body_pruned_at),
    attachments: parseAttachmentsList(r.attachments),
    isRestricted: Boolean(r.is_restricted),
    isRead: readIds.has(id),
    aiMatchStatus: asNullableStr(r.ai_match_status),
    aiMatchCandidates: Array.isArray(r.ai_match_candidates)
      ? (r.ai_match_candidates as EmailListItem["aiMatchCandidates"])
      : [],
    importance: asNullableNum(r.importance),
    importanceReason: asNullableStr(r.importance_reason),
    aiAttachmentMeta: (r.ai_attachment_meta as EmailListItem["aiAttachmentMeta"]) ?? null,
  };
}

export async function getAdminEmailsQueueData(locale: AppLocale, unmatchedPage = 1, restrictedPage = 1): Promise<AdminEmailsQueueBundle> {
  const session = await requireAdmin({ locale });
  const uRange = buildPaginationRange(unmatchedPage, PAGE_SIZE);
  const rRange = buildPaginationRange(restrictedPage, PAGE_SIZE);

  const queueCols =
    "id, imap_uid, student_id, application_id, matched_by, sender, sender_name, subject, received_at, body_text, body_pruned_at, attachments, is_restricted, ai_match_status, ai_match_candidates, importance, importance_reason, ai_attachment_meta";
  const [uRes, rRes, readsRes] = await Promise.all([
    session.supabase.from("emails").select(queueCols, { count: "exact" }).is("student_id", null).eq("is_restricted", false).order("received_at", { ascending: false }).range(uRange.from, uRange.to),
    session.supabase.from("emails").select(queueCols, { count: "exact" }).eq("is_restricted", true).order("received_at", { ascending: false }).range(rRange.from, rRange.to),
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

export async function getAdminInboxSyncData(locale: AppLocale): Promise<{ status: InboxConfigStatus; runs: SyncRunRecord[] }> {
  const session = await requireAdmin({ locale });
  const [retentionMonths, runsRes] = await Promise.all([
    readRetentionMonthsSetting(session.supabase),
    session.supabase.from("sync_runs").select("*, profiles(full_name)").order("started_at", { ascending: false }).limit(20),
  ]);

  const runs: SyncRunRecord[] = (runsRes.data ?? []).map((r) => ({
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
    triggeredByName: (r.profiles as { full_name?: string } | null)?.full_name ?? null,
  }));

  return { status: getInboxConfigStatus(retentionMonths), runs };
}
