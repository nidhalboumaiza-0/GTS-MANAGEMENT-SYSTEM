import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin, type StaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export interface SystemHealthErrorEntry {
  id: string;
  source: "sync_runs";
  startedAt: string;
  status: string;
  message: string;
  messageKey?: "inboxNotConfigured" | "runTimedOut" | null;
}

export interface SystemHealthData {
  lastSync: { status: string; startedAt: string; finishedAt: string | null; fetched: number; matched: number; failed: number; pruned: number } | null;
  lastDigest: { createdAt: string; recipientCount: number } | null;
  recentErrors: SystemHealthErrorEntry[];
  aiBudget: { month: string; spendUsd: number; budgetUsd: number; percent: number };
  voiceMinutesThisMonth: number;
  storage: {
    documentFilesCount: number;
    documentFilesBytes: number;
    pdfTemplatesCount: number;
    pdfTemplatesBytes: number;
    totalBytes: number;
    orphanTemplatesCount: number;
    orphanTemplatesBytes: number;
  };
}

const TIME_BUDGET_PAUSE_NOTE = "Paused at time budget; next run resumes";

/** Excludes completed time-budget pauses because pausing and resuming on the next run is not an error. */
export function filterHealthErrors<T extends { status: string; error: string | null }>(rows: T[]): T[] {
  return rows.filter((r) => !(r.status === "completed" && r.error === TIME_BUDGET_PAUSE_NOTE));
}

export function mapHealthErrorKey(raw: string | null | undefined): "inboxNotConfigured" | "runTimedOut" | null {
  if (!raw) return null;
  if (raw === "Inbox not configured") return "inboxNotConfigured";
  if (raw.startsWith("Run timed out")) return "runTimedOut";
  return null;
}

/** Strips emails, tokens, passport-like IDs, and long numeric sequences so zero PII appears in health errors. */
export function sanitizeHealthErrorMessage(raw: string | null | undefined): string {
  if (!raw) return "Unknown error";
  return raw
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b[A-Z]{1,2}\d{6,9}\b/gi, "[id]")
    .replace(/\b\d{6,}\b/g, "[num]")
    .slice(0, 180);
}

function getCurrentMonthBounds(): { month: string; startIso: string; endIso: string } {
  const now = new Date();
  const year = now.getUTCFullYear();
  const monthIdx = now.getUTCMonth();
  const month = `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
  return {
    month,
    startIso: new Date(Date.UTC(year, monthIdx, 1)).toISOString(),
    endIso: new Date(Date.UTC(year, monthIdx + 1, 1)).toISOString(),
  };
}

function summarizeLastDigest(rows: Array<{ created_at: string }> | null): SystemHealthData["lastDigest"] {
  const latestDigestAt = rows?.[0]?.created_at ?? null;
  if (!latestDigestAt) return null;
  const day = latestDigestAt.slice(0, 10);
  return { createdAt: latestDigestAt, recipientCount: (rows ?? []).filter((d) => d.created_at.slice(0, 10) === day).length };
}

function summarizeLastSync(row: { status: string; started_at: string; finished_at: string | null; fetched: number; matched: number; failed: number; pruned: number } | null): SystemHealthData["lastSync"] {
  return row ? { status: row.status, startedAt: row.started_at, finishedAt: row.finished_at, fetched: row.fetched, matched: row.matched, failed: row.failed, pruned: row.pruned } : null;
}

async function fetchOrphanPdfTemplates(): Promise<{ count: number; bytes: number }> {
  const admin = createAdminClient();
  const [tplRowsRes, objListRes] = await Promise.all([
    admin.from("pdf_form_templates").select("storage_path"),
    admin.storage.from("pdf-templates").list("pdf-templates", { limit: 1000 }),
  ]);
  const referenced = new Set((tplRowsRes.data ?? []).map((r) => r.storage_path));
  let count = 0;
  let bytes = 0;
  for (const obj of objListRes.data ?? []) {
    const fullPath = `pdf-templates/${obj.name}`;
    if (!referenced.has(fullPath)) {
      count += 1;
      bytes += Number((obj.metadata as { size?: number } | null)?.size ?? 0);
    }
  }
  return { count, bytes };
}

interface SqlHealthTotals {
  spend_usd: number; voice_seconds: number; doc_count: number; doc_bytes: number; tpl_count: number; tpl_bytes: number;
}

function normalizeSqlTotals(data: Record<string, unknown>): SqlHealthTotals {
  return {
    spend_usd: Number(data.spend_usd ?? 0), voice_seconds: Number(data.voice_seconds ?? 0),
    doc_count: Number(data.doc_count ?? 0), doc_bytes: Number(data.doc_bytes ?? 0),
    tpl_count: Number(data.tpl_count ?? 0), tpl_bytes: Number(data.tpl_bytes ?? 0),
  };
}

async function fetchTotalsFromSql(sb: StaffSession["supabase"], startIso: string, endIso: string): Promise<SqlHealthTotals> {
  const rpcClient = sb as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
  };
  const { data, error } = await rpcClient.rpc("get_admin_system_health_totals", { p_start: startIso, p_end: endIso });
  if (!error && data && typeof data === "object") return normalizeSqlTotals(data as Record<string, unknown>);
  // Safe fallback when dev DB has not applied the new migration yet: use existing spend RPC + exact head counts.
  const [spendRpc, docsHead, tplHead] = await Promise.all([
    sb.rpc("get_ai_monthly_spend_summary"),
    sb.from("document_files").select("id", { count: "exact", head: true }),
    sb.from("pdf_form_templates").select("id", { count: "exact", head: true }),
  ]);
  const spendObj = (spendRpc.data ?? {}) as { month_spend_usd?: number };
  return { spend_usd: Number(spendObj.month_spend_usd ?? 0), voice_seconds: 0, doc_count: docsHead.count ?? 0, doc_bytes: 0, tpl_count: tplHead.count ?? 0, tpl_bytes: 0 };
}

export async function getSystemHealthData(locale: AppLocale): Promise<SystemHealthData> {
  const session = await requireAdmin({ locale });
  const sb = session.supabase;
  const { month, startIso, endIso } = getCurrentMonthBounds();
  const [lastSyncRes, errRunsRes, digestRes, spendRpcRes, totals, orphans] = await Promise.all([
    sb.from("sync_runs").select("status, started_at, finished_at, fetched, matched, failed, pruned").order("started_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("sync_runs").select("id, started_at, status, error").not("error", "is", null).neq("error", TIME_BUDGET_PAUSE_NOTE).order("started_at", { ascending: false }).limit(10),
    sb.from("notifications").select("created_at").eq("type", "daily_digest").order("created_at", { ascending: false }).limit(50),
    sb.rpc("get_ai_monthly_spend_summary"),
    fetchTotalsFromSql(sb, startIso, endIso),
    fetchOrphanPdfTemplates(),
  ]);
  const spendSummary = (spendRpcRes.data ?? {}) as { month_spend_usd?: number; monthly_budget_usd?: number };
  const spendUsd = Number(spendSummary.month_spend_usd ?? totals.spend_usd ?? 0);
  const budgetUsd = Number(spendSummary.monthly_budget_usd ?? 10) || 10;
  return {
    lastSync: summarizeLastSync(lastSyncRes.data),
    lastDigest: summarizeLastDigest(digestRes.data),
    recentErrors: filterHealthErrors(errRunsRes.data ?? []).map((r) => ({
      id: r.id, source: "sync_runs" as const, startedAt: r.started_at, status: r.status,
      message: sanitizeHealthErrorMessage(r.error), messageKey: mapHealthErrorKey(r.error),
    })),
    aiBudget: { month, spendUsd, budgetUsd, percent: Math.min(999, Math.round((spendUsd / budgetUsd) * 100)) },
    voiceMinutesThisMonth: Math.round((totals.voice_seconds / 60) * 10) / 10,
    storage: {
      documentFilesCount: totals.doc_count, documentFilesBytes: totals.doc_bytes,
      pdfTemplatesCount: totals.tpl_count, pdfTemplatesBytes: totals.tpl_bytes,
      totalBytes: totals.doc_bytes + totals.tpl_bytes,
      orphanTemplatesCount: orphans.count, orphanTemplatesBytes: orphans.bytes,
    },
  };
}
