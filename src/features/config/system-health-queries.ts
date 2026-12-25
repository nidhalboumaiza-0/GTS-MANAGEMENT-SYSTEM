import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

export interface SystemHealthErrorEntry {
  id: string;
  source: "sync_runs";
  startedAt: string;
  status: string;
  message: string;
}

export interface SystemHealthData {
  lastSync: {
    status: string;
    startedAt: string;
    finishedAt: string | null;
    fetched: number;
    matched: number;
    failed: number;
    pruned: number;
  } | null;
  lastDigest: {
    createdAt: string;
    recipientCount: number;
  } | null;
  recentErrors: SystemHealthErrorEntry[];
  aiBudget: {
    month: string;
    spendUsd: number;
    budgetUsd: number;
    percent: number;
  };
  voiceMinutesThisMonth: number;
  storage: {
    documentFilesCount: number;
    documentFilesBytes: number;
    pdfTemplatesCount: number;
    pdfTemplatesBytes: number;
    totalBytes: number;
  };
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
  const startIso = new Date(Date.UTC(year, monthIdx, 1)).toISOString();
  const endIso = new Date(Date.UTC(year, monthIdx + 1, 1)).toISOString();
  return { month, startIso, endIso };
}

function parseBudgetUsd(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === "string") {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 10;
}

function summarizeLastDigest(rows: Array<{ created_at: string }> | null): SystemHealthData["lastDigest"] {
  const latestDigestAt = rows?.[0]?.created_at ?? null;
  if (!latestDigestAt) return null;
  const day = latestDigestAt.slice(0, 10);
  const recipientCount = (rows ?? []).filter((d) => d.created_at.slice(0, 10) === day).length;
  return { createdAt: latestDigestAt, recipientCount };
}

function summarizeLastSync(
  row: { status: string; started_at: string; finished_at: string | null; fetched: number; matched: number; failed: number; pruned: number } | null,
): SystemHealthData["lastSync"] {
  if (!row) return null;
  return {
    status: row.status, startedAt: row.started_at, finishedAt: row.finished_at,
    fetched: row.fetched, matched: row.matched, failed: row.failed, pruned: row.pruned,
  };
}

function sumBytes(rows: Array<Record<string, number | null>> | null, key: string): number {
  return (rows ?? []).reduce((sum, r) => sum + Number(r[key] ?? 0), 0);
}

export async function getSystemHealthData(locale: AppLocale): Promise<SystemHealthData> {
  const session = await requireAdmin({ locale });
  const sb = session.supabase;
  const { month, startIso, endIso } = getCurrentMonthBounds();
  const [lastSyncRes, errRunsRes, digestRes, spendRes, budgetRes, voiceRes, docsRes, tplRes] = await Promise.all([
    sb.from("sync_runs").select("status, started_at, finished_at, fetched, matched, failed, pruned").order("started_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("sync_runs").select("id, started_at, status, error").not("error", "is", null).order("started_at", { ascending: false }).limit(10),
    sb.from("notifications").select("created_at").eq("type", "daily_digest").order("created_at", { ascending: false }).limit(50),
    sb.from("ai_usage").select("cost_usd").gte("created_at", startIso).lt("created_at", endIso),
    sb.from("app_settings").select("value").eq("key", "ai_monthly_budget_usd").maybeSingle(),
    sb.from("ai_usage").select("input_tokens").eq("feature", "voice_transcribe").gte("created_at", startIso).lt("created_at", endIso),
    sb.from("document_files").select("size"),
    sb.from("pdf_form_templates").select("file_size"),
  ]);
  const spendUsd = (spendRes.data ?? []).reduce((sum, r) => sum + Number(r.cost_usd ?? 0), 0);
  const budgetUsd = parseBudgetUsd(budgetRes.data?.value);
  const docBytes = sumBytes(docsRes.data, "size");
  const tplBytes = sumBytes(tplRes.data, "file_size");
  return {
    lastSync: summarizeLastSync(lastSyncRes.data),
    lastDigest: summarizeLastDigest(digestRes.data),
    recentErrors: (errRunsRes.data ?? []).map((r) => ({ id: r.id, source: "sync_runs" as const, startedAt: r.started_at, status: r.status, message: sanitizeHealthErrorMessage(r.error) })),
    aiBudget: { month, spendUsd, budgetUsd, percent: Math.min(999, Math.round((spendUsd / budgetUsd) * 100)) },
    voiceMinutesThisMonth: Math.round(((voiceRes.data ?? []).reduce((sum, r) => sum + Number(r.input_tokens ?? 0), 0) / 60) * 10) / 10,
    storage: { documentFilesCount: docsRes.data?.length ?? 0, documentFilesBytes: docBytes, pdfTemplatesCount: tplRes.data?.length ?? 0, pdfTemplatesBytes: tplBytes, totalBytes: docBytes + tplBytes },
  };
}
