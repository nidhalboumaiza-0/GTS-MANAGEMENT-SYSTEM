import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database, Json } from "@/lib/supabase/database.types";
import { ImapFlowInboxClient, readInboxCredentials, type EmailInboxClient, type ImapMailboxHandle, type ImapMessagePayload } from "./imap-client";
import { matchEmailToStudent, type MatchApplicationRecord, type MatchStudentRecord, type MatchUniversityDomainRecord } from "./matching";
import { parseRawEmail } from "./parser";
import type { InboxConfigStatus } from "./types";

const DEFAULT_RETENTION_MONTHS = 12;
const DEFAULT_BATCH_SIZE = 20;

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

export function getInboxConfigStatus(
  retentionMonths = DEFAULT_RETENTION_MONTHS,
  env: Record<string, string | undefined> = process.env,
): InboxConfigStatus {
  const creds = readInboxCredentials(env);
  return { configured: creds !== null, inboxEmailMasked: creds ? maskEmailAddress(creds.email) : null, retentionMonths };
}

export async function readRetentionMonthsSetting(admin: SupabaseClient<Database>): Promise<number> {
  const { data } = await admin.from("app_settings").select("value").eq("key", "email_retention_months").maybeSingle();
  const raw = data?.value;
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1) return raw;
  if (typeof raw === "string") {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isInteger(parsed) && parsed >= 1) return parsed;
  }
  return DEFAULT_RETENTION_MONTHS;
}

export async function pruneExpiredEmailBodies(admin: SupabaseClient<Database>, now: Date = new Date()): Promise<number> {
  const months = await readRetentionMonthsSetting(admin);
  const cutoff = new Date(now.getTime());
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  const { data, error } = await admin
    .from("emails")
    .update({ body_text: null, body_pruned_at: now.toISOString() })
    .not("body_text", "is", null)
    .lt("received_at", cutoff.toISOString())
    .select("id");
  if (error) throw new Error(`Failed pruning expired email text: ${error.message}`);
  return data?.length ?? 0;
}

interface LookupCache {
  students: MatchStudentRecord[];
  applications: MatchApplicationRecord[];
  universities: MatchUniversityDomainRecord[];
}

async function loadMatchingLookups(admin: SupabaseClient<Database>): Promise<LookupCache> {
  const [stuRes, appRes, uniRes] = await Promise.all([
    admin.from("students").select("id, application_email, email"),
    admin.from("applications").select("id, student_id, university_id, status, applied_on"),
    admin.from("universities").select("id, email_domains").eq("is_active", true),
  ]);
  return {
    students: (stuRes.data ?? []).map((s) => ({ id: s.id, applicationEmail: s.application_email, email: s.email })),
    applications: (appRes.data ?? []).map((a) => ({
      id: a.id,
      studentId: a.student_id,
      universityId: a.university_id,
      status: a.status,
      appliedOn: a.applied_on,
    })),
    universities: (uniRes.data ?? []).map((u) => ({ id: u.id, emailDomains: u.email_domains ?? [] })),
  };
}

interface SyncCounters {
  fetched: number;
  matched: number;
  unmatched: number;
  restricted: number;
  failed: number;
  lastUid: number | null;
  uidValidity: number | null;
}

async function buildEmailInsertRow(
  payload: ImapMessagePayload,
  uidValidity: bigint,
  agencyInboxEmail: string | null,
  lookups: LookupCache,
): Promise<Database["public"]["Tables"]["emails"]["Insert"]> {
  const parsed = await parseRawEmail({ raw: payload.source, bodyStructure: payload.bodyStructure, agencyInboxEmail });
  const match = parsed.isRestricted
    ? { studentId: null, matchedBy: null, applicationId: null }
    : matchEmailToStudent({ headerCandidates: parsed.headerCandidates, sender: parsed.sender, ...lookups });
  return {
    imap_uid: payload.uid,
    uid_validity: Number(uidValidity),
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

async function processMailboxBatch(params: {
  admin: SupabaseClient<Database>;
  mailbox: ImapMailboxHandle;
  uids: number[];
  agencyInboxEmail: string | null;
  lookups: LookupCache;
  counters: SyncCounters;
}): Promise<void> {
  const payloads = await params.mailbox.fetchMessagesByUids(params.uids);
  const rows: Database["public"]["Tables"]["emails"]["Insert"][] = [];
  for (const payload of payloads) {
    try {
      rows.push(await buildEmailInsertRow(payload, params.mailbox.uidValidity, params.agencyInboxEmail, params.lookups));
    } catch {
      params.counters.failed += 1;
    }
  }
  if (rows.length > 0) {
    const { data, error } = await params.admin.from("emails").upsert(rows, { onConflict: "message_id", ignoreDuplicates: true }).select("id, student_id, is_restricted");
    if (error) throw new Error(`Failed storing synced emails: ${error.message}`);
    for (const row of data ?? []) {
      params.counters.fetched += 1;
      if (row.is_restricted) params.counters.restricted += 1;
      else if (row.student_id) params.counters.matched += 1;
      else params.counters.unmatched += 1;
    }
  }
  const maxUid = params.uids.at(-1);
  if (typeof maxUid === "number") params.counters.lastUid = maxUid;
}

export interface EmailSyncResult {
  runId: string;
  status: "completed" | "not_configured" | "failed";
  uidValidity: number | null;
  lastUid: number | null;
  fetched: number;
  matched: number;
  unmatched: number;
  restricted: number;
  failed: number;
  pruned: number;
  error: string | null;
}

async function finishSyncRun(
  admin: SupabaseClient<Database>,
  runId: string,
  status: EmailSyncResult["status"],
  counters: SyncCounters,
  pruned: number,
  error: string | null,
): Promise<EmailSyncResult> {
  await admin
    .from("sync_runs")
    .update({ status, finished_at: new Date().toISOString(), uid_validity: counters.uidValidity, last_uid: counters.lastUid, fetched: counters.fetched, matched: counters.matched, unmatched: counters.unmatched, restricted: counters.restricted, failed: counters.failed, pruned, error: error ? error.slice(0, 500) : null })
    .eq("id", runId);
  return { runId, status, ...counters, pruned, error };
}

async function syncAllNewBatches(params: {
  admin: SupabaseClient<Database>;
  client: EmailInboxClient;
  batchSize: number;
  counters: SyncCounters;
}): Promise<void> {
  const lookups = await loadMatchingLookups(params.admin);
  const agencyInboxEmail = params.client.getInboxAddress();
  await params.client.withReadOnlyMailbox(async (mailbox) => {
    const currentValidity = Number(mailbox.uidValidity);
    const validityChanged = params.counters.uidValidity !== null && params.counters.uidValidity !== currentValidity;
    params.counters.uidValidity = currentValidity;
    if (validityChanged) params.counters.lastUid = 0;
    const uids = await mailbox.fetchUids(validityChanged ? 1 : (params.counters.lastUid ?? 0) + 1);
    for (let i = 0; i < uids.length; i += params.batchSize) {
      await processMailboxBatch({
        admin: params.admin,
        mailbox,
        uids: uids.slice(i, i + params.batchSize),
        agencyInboxEmail,
        lookups,
        counters: params.counters,
      });
    }
  });
}

async function createSyncRunRow(admin: SupabaseClient<Database>, triggeredBy: string | null): Promise<string> {
  const { data, error } = await admin.from("sync_runs").insert({ status: "running", triggered_by: triggeredBy }).select("id").single();
  if (error || !data) throw new Error(`Failed starting sync_runs: ${error?.message ?? "unknown"}`);
  return data.id;
}

async function initSyncCounters(admin: SupabaseClient<Database>): Promise<SyncCounters> {
  const { data } = await admin
    .from("sync_runs")
    .select("uid_validity, last_uid")
    .eq("status", "completed")
    .not("uid_validity", "is", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { fetched: 0, matched: 0, unmatched: 0, restricted: 0, failed: 0, lastUid: data?.last_uid ?? null, uidValidity: data?.uid_validity ?? null };
}

export async function runEmailSync(opts: {
  inboxClient?: EmailInboxClient;
  triggeredByUserId?: string | null;
  batchSize?: number;
  adminClient?: SupabaseClient<Database>;
  now?: Date;
} = {}): Promise<EmailSyncResult> {
  const admin = opts.adminClient ?? createAdminClient();
  const client = opts.inboxClient ?? new ImapFlowInboxClient();
  const batchSize = Math.max(1, Math.min(100, opts.batchSize ?? DEFAULT_BATCH_SIZE));
  const runId = await createSyncRunRow(admin, opts.triggeredByUserId ?? null);
  const pruned = await pruneExpiredEmailBodies(admin, opts.now ?? new Date()).catch(() => 0);
  const counters = await initSyncCounters(admin);

  if (!client.isConfigured()) {
    return finishSyncRun(admin, runId, "not_configured", { ...counters, lastUid: null, uidValidity: null }, pruned, "Inbox not configured");
  }

  try {
    await syncAllNewBatches({ admin, client, batchSize, counters });
    return finishSyncRun(admin, runId, "completed", counters, pruned, null);
  } catch (err) {
    return finishSyncRun(admin, runId, "failed", counters, pruned, err instanceof Error ? err.message : "IMAP sync error");
  }
}
