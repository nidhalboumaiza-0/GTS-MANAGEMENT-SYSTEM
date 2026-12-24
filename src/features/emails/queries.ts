import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import {
  asNullableNum,
  asNullableStr,
  parseAttachmentsList,
} from "./queries-to-check";
import { getInboxConfigStatus, readRetentionMonthsSetting } from "./sync";
import type {
  AdminEmailsQueueBundle,
  EmailListItem,
  InboxConfigStatus,
  SyncRunRecord,
} from "./types";

const PAGE_SIZE = 20;

function buildPaginationRange(page: number, pageSize: number) {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.trunc(page) : 1;
  const from = (safePage - 1) * pageSize;
  return { page: safePage, from, to: from + pageSize - 1 };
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
