import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TRAINING_CENTER_KIND } from "@/features/universities";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { ImapFlowInboxClient, readInboxCredentials, type EmailInboxClient, type ImapMailboxHandle } from "./imap-client";
import { readRetentionMonthsSetting, runEmailRetentionJob } from "./retention";
import { parseBatchPayloads, upsertBatchWithFallback, type SyncBatchCounters, type SyncLookupCache } from "./sync-batch";
import type { InboxConfigStatus } from "./types";

export { readRetentionMonthsSetting };

const DEFAULT_RETENTION_MONTHS = 12;
const DEFAULT_SYNC_START_DAYS = 30;
const DEFAULT_BATCH_SIZE = 20;
const STALE_RUN_TIMEOUT_MS = 15 * 60 * 1000;
export const TIME_BUDGET_PAUSE_NOTE = "Paused at time budget; next run resumes";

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

export async function readSyncStartDaysSetting(admin: SupabaseClient<Database>): Promise<number> {
  const { data } = await admin.from("app_settings").select("value").eq("key", "email_sync_start_days").maybeSingle();
  const raw = data?.value;
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= 365) return raw;
  if (typeof raw === "string") {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 365) return parsed;
  }
  return DEFAULT_SYNC_START_DAYS;
}

export async function pruneExpiredEmailBodies(admin: SupabaseClient<Database>, now: Date = new Date()): Promise<number> {
  // Kept exported for existing callers; runEmailSync no longer calls retention.
  const res = await runEmailRetentionJob({ admin, now, dryRun: false });
  return res.prunedCount;
}

async function loadMatchingLookups(admin: SupabaseClient<Database>): Promise<SyncLookupCache> {
  const [stuRes, appRes, uniRes] = await Promise.all([
    admin.from("students").select("id, application_email, email"),
    admin.from("applications").select("id, student_id, university_id, status, applied_on"),
    admin.from("universities").select("id, email_domains").eq("is_active", true).neq("kind", TRAINING_CENTER_KIND),
  ]);
  return {
    students: (stuRes.data ?? []).map((s) => ({ id: s.id, applicationEmail: s.application_email, email: s.email })),
    applications: (appRes.data ?? []).map((a) => ({
      id: a.id, studentId: a.student_id, universityId: a.university_id, status: a.status, appliedOn: a.applied_on,
    })),
    universities: (uniRes.data ?? []).map((u) => ({ id: u.id, emailDomains: u.email_domains ?? [] })),
  };
}

async function persistRunCheckpoint(admin: SupabaseClient<Database>, runId: string, c: SyncBatchCounters): Promise<void> {
  await admin.from("sync_runs").update({
    uid_validity: c.uidValidity, last_uid: c.lastUid, fetched: c.fetched,
    matched: c.matched, unmatched: c.unmatched, restricted: c.restricted, failed: c.failed,
  }).eq("id", runId);
}

async function processMailboxBatch(params: {
  admin: SupabaseClient<Database>; runId: string; mailbox: ImapMailboxHandle;
  uids: number[]; agencyInboxEmail: string | null; lookups: SyncLookupCache; counters: SyncBatchCounters; now: Date;
}): Promise<void> {
  const payloads = await params.mailbox.fetchMessagesByUids(params.uids);
  const { rows, maxHandledUid } = await parseBatchPayloads({
    uids: params.uids, payloadByUid: new Map(payloads.map((p) => [p.uid, p])),
    uidValidity: params.mailbox.uidValidity, agencyInboxEmail: params.agencyInboxEmail,
    lookups: params.lookups, counters: params.counters, now: params.now,
  });
  await upsertBatchWithFallback(params.admin, rows, params.counters);
  params.counters.lastUid = Math.max(params.counters.lastUid ?? 0, maxHandledUid);
  // Save checkpoint after EVERY batch so timeouts or later failures never loop back to UID 1.
  await persistRunCheckpoint(params.admin, params.runId, params.counters);
}

export interface EmailSyncResult {
  runId: string; status: "completed" | "not_configured" | "failed";
  uidValidity: number | null; lastUid: number | null;
  fetched: number; matched: number; unmatched: number; restricted: number; failed: number; pruned: number;
  error: string | null; timeBudgetReached?: boolean;
}

async function failStaleRunningRuns(admin: SupabaseClient<Database>, now: Date): Promise<void> {
  const cutoffIso = new Date(now.getTime() - STALE_RUN_TIMEOUT_MS).toISOString();
  await admin
    .from("sync_runs")
    .update({ status: "failed", finished_at: now.toISOString(), error: "Run timed out (stale > 15 min)" })
    .eq("status", "running")
    .lt("started_at", cutoffIso);
}

async function finishSyncRun(
  admin: SupabaseClient<Database>, runId: string, status: EmailSyncResult["status"],
  c: SyncBatchCounters, error: string | null, timeBudgetReached = false,
): Promise<EmailSyncResult> {
  await admin.from("sync_runs").update({
    status, finished_at: new Date().toISOString(), uid_validity: c.uidValidity, last_uid: c.lastUid,
    fetched: c.fetched, matched: c.matched, unmatched: c.unmatched, restricted: c.restricted,
    failed: c.failed, pruned: 0, error: error ? error.slice(0, 500) : null,
  }).eq("id", runId);
  return { runId, status, ...c, pruned: 0, error, timeBudgetReached };
}

async function initSyncCounters(admin: SupabaseClient<Database>): Promise<SyncBatchCounters> {
  // Resume from the latest saved position regardless of whether that run completed or failed.
  const { data } = await admin.from("sync_runs").select("uid_validity, last_uid")
    .not("uid_validity", "is", null).not("last_uid", "is", null)
    .order("started_at", { ascending: false }).limit(1).maybeSingle();
  return { fetched: 0, matched: 0, unmatched: 0, restricted: 0, failed: 0, lastUid: data?.last_uid ?? null, uidValidity: data?.uid_validity ?? null };
}

async function syncAllNewBatches(params: {
  admin: SupabaseClient<Database>; runId: string; client: EmailInboxClient;
  batchSize: number; counters: SyncBatchCounters; now: Date; deadlineMs?: number;
}): Promise<{ timeBudgetReached: boolean }> {
  const lookups = await loadMatchingLookups(params.admin);
  const agencyInboxEmail = params.client.getInboxAddress();
  const hasCheckpoint = params.counters.uidValidity !== null && params.counters.lastUid !== null;
  let timeBudgetReached = false;

  await params.client.withReadOnlyMailbox(async (mailbox) => {
    const currentValidity = Number(mailbox.uidValidity);
    const validityChanged = params.counters.uidValidity !== null && params.counters.uidValidity !== currentValidity;
    params.counters.uidValidity = currentValidity;
    if (validityChanged) params.counters.lastUid = 0;

    // Apply email_sync_start_days both on the first run AND when uidValidity changes (mailbox renumbered).
    const needSinceLimit = validityChanged || !hasCheckpoint;
    const startDays = needSinceLimit ? await readSyncStartDaysSetting(params.admin) : null;
    const sinceDate = startDays !== null ? new Date(params.now.getTime() - startDays * 86_400_000) : undefined;
    const startUid = validityChanged ? 1 : (params.counters.lastUid ?? 0) + 1;
    const uids = await mailbox.fetchUids(startUid, needSinceLimit ? { sinceDate } : undefined);

    for (let i = 0; i < uids.length; i += params.batchSize) {
      if (params.deadlineMs && Date.now() >= params.deadlineMs) { timeBudgetReached = true; break; }
      await processMailboxBatch({
        admin: params.admin, runId: params.runId, mailbox,
        uids: uids.slice(i, i + params.batchSize), agencyInboxEmail, lookups, counters: params.counters, now: params.now,
      });
    }
  });
  return { timeBudgetReached };
}

async function createSyncRunRow(admin: SupabaseClient<Database>, triggeredByUserId: string | null): Promise<string> {
  const { data: runRow, error: runErr } = await admin.from("sync_runs").insert({ status: "running", triggered_by: triggeredByUserId }).select("id").single();
  if (runErr || !runRow) throw new Error(`Failed starting sync_runs: ${runErr?.message ?? "unknown"}`);
  return runRow.id;
}

export async function runEmailSync(opts: {
  inboxClient?: EmailInboxClient; triggeredByUserId?: string | null; batchSize?: number;
  adminClient?: SupabaseClient<Database>; now?: Date; deadlineMs?: number;
} = {}): Promise<EmailSyncResult> {
  const admin = opts.adminClient ?? createAdminClient();
  const client = opts.inboxClient ?? new ImapFlowInboxClient();
  const now = opts.now ?? new Date();
  const batchSize = Math.max(1, Math.min(100, opts.batchSize ?? DEFAULT_BATCH_SIZE));
  await failStaleRunningRuns(admin, now);
  const runId = await createSyncRunRow(admin, opts.triggeredByUserId ?? null);
  const counters = await initSyncCounters(admin);
  if (!client.isConfigured()) return finishSyncRun(admin, runId, "not_configured", { ...counters, lastUid: null, uidValidity: null }, "Inbox not configured");
  try {
    const out = await syncAllNewBatches({ admin, runId, client, batchSize, counters, now, deadlineMs: opts.deadlineMs });
    return finishSyncRun(admin, runId, "completed", counters, out.timeBudgetReached ? TIME_BUDGET_PAUSE_NOTE : null, out.timeBudgetReached);
  } catch (err) {
    return finishSyncRun(admin, runId, "failed", counters, err instanceof Error ? err.message : "IMAP sync error");
  }
}
