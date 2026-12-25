import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { ImapMessagePayload } from "./imap-client";
import { matchEmailToStudent, type MatchApplicationRecord, type MatchStudentRecord, type MatchUniversityDomainRecord } from "./matching";
import { parseRawEmail } from "./parser";

export interface SyncLookupCache {
  students: MatchStudentRecord[];
  applications: MatchApplicationRecord[];
  universities: MatchUniversityDomainRecord[];
}

export interface SyncBatchCounters {
  fetched: number;
  matched: number;
  unmatched: number;
  restricted: number;
  failed: number;
  lastUid: number | null;
  uidValidity: number | null;
}

type EmailInsertRow = Database["public"]["Tables"]["emails"]["Insert"];

async function buildEmailInsertRow(params: {
  payload: ImapMessagePayload;
  uidValidity: bigint;
  agencyInboxEmail: string | null;
  lookups: SyncLookupCache;
  now: Date;
}): Promise<EmailInsertRow> {
  const parsed = await parseRawEmail({
    raw: params.payload.source,
    bodyStructure: params.payload.bodyStructure,
    agencyInboxEmail: params.agencyInboxEmail,
    internalDate: params.payload.internalDate,
    now: params.now,
  });
  const match = parsed.isRestricted
    ? { studentId: null, matchedBy: null, applicationId: null }
    : matchEmailToStudent({ headerCandidates: parsed.headerCandidates, sender: parsed.sender, ...params.lookups });
  return {
    imap_uid: params.payload.uid,
    uid_validity: Number(params.uidValidity),
    message_id: parsed.messageId,
    student_id: match.studentId,
    application_id: match.applicationId,
    matched_by: match.matchedBy,
    sender: parsed.sender,
    sender_name: parsed.senderName,
    subject: parsed.subject,
    received_at: parsed.receivedAt,
    body_text: parsed.bodyText,
    attachments: parsed.attachments as unknown as NonNullable<Json>,
    is_restricted: parsed.isRestricted,
    ai_status: parsed.isRestricted ? "skipped" : "pending",
  };
}

export async function parseBatchPayloads(params: {
  uids: number[];
  payloadByUid: Map<number, ImapMessagePayload>;
  uidValidity: bigint;
  agencyInboxEmail: string | null;
  lookups: SyncLookupCache;
  counters: SyncBatchCounters;
  now: Date;
}): Promise<{ rows: EmailInsertRow[]; maxHandledUid: number }> {
  const rows: EmailInsertRow[] = [];
  let maxHandledUid = params.counters.lastUid ?? 0;
  for (const uid of params.uids) {
    maxHandledUid = Math.max(maxHandledUid, uid);
    const payload = params.payloadByUid.get(uid);
    if (!payload) {
      params.counters.failed += 1;
      console.warn(`[email-sync] missing payload for uid=${uid}`);
      continue;
    }
    try {
      rows.push(await buildEmailInsertRow({
        payload, uidValidity: params.uidValidity, agencyInboxEmail: params.agencyInboxEmail,
        lookups: params.lookups, now: params.now,
      }));
    } catch {
      params.counters.failed += 1;
      console.warn(`[email-sync] failed parsing uid=${uid}`);
    }
  }
  return { rows, maxHandledUid };
}

function countInsertedRows(data: Array<{ student_id: string | null; is_restricted: boolean }>, c: SyncBatchCounters): void {
  for (const row of data) {
    c.fetched += 1;
    if (row.is_restricted) c.restricted += 1;
    else if (row.student_id) c.matched += 1;
    else c.unmatched += 1;
  }
}

/**
 * Inserts a batch of emails; if the group upsert fails, falls back to one-by-one inserts
 * so a single malformed email never blocks the rest. If ALL rows fail, throws so the run
 * stops without advancing the checkpoint (database outage, not a bad email).
 */
export async function upsertBatchWithFallback(
  admin: SupabaseClient<Database>,
  rows: EmailInsertRow[],
  counters: SyncBatchCounters,
): Promise<void> {
  if (rows.length === 0) return;
  const bulk = await admin
    .from("emails")
    .upsert(rows, { onConflict: "message_id", ignoreDuplicates: true })
    .select("id, student_id, is_restricted");
  if (!bulk.error) {
    countInsertedRows(bulk.data ?? [], counters);
    return;
  }

  let refusedCount = 0;
  const refusedUids: number[] = [];
  for (const row of rows) {
    const single = await admin
      .from("emails")
      .upsert([row], { onConflict: "message_id", ignoreDuplicates: true })
      .select("id, student_id, is_restricted");
    if (single.error) {
      refusedCount += 1;
      refusedUids.push(row.imap_uid ?? -1);
      continue;
    }
    countInsertedRows(single.data ?? [], counters);
  }

  if (refusedCount === rows.length) {
    throw new Error(`Failed storing synced emails (all ${rows.length} refused): ${bulk.error.message}`);
  }
  counters.failed += refusedCount;
  for (const uid of refusedUids) {
    console.warn(`[email-sync] failed storing uid=${uid}`);
  }
}
