import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type SyncBannerReason = "last_run_failed" | "stale_24h" | "none";

export interface SyncHealthStatus {
  lastSuccessAt: string | null;
  lastRunStatus: string | null;
  lastRunAt: string | null;
  lastRunError: string | null;
  reason: SyncBannerReason;
}

const STALE_MS = 24 * 60 * 60 * 1000;

export function computeSyncBannerReason(params: {
  lastRunStatus: string | null;
  lastSuccessAt: string | null;
  hasAnyRun: boolean;
  nowMs?: number;
}): SyncBannerReason {
  if (params.lastRunStatus === "failed") return "last_run_failed";
  if (!params.hasAnyRun) return "none";
  if (!params.lastSuccessAt) return "stale_24h";
  const now = params.nowMs ?? Date.now();
  const successMs = Date.parse(params.lastSuccessAt);
  if (Number.isNaN(successMs) || now - successMs > STALE_MS) return "stale_24h";
  return "none";
}

function firstNonNull(a: string | null | undefined, b: string | null | undefined): string | null {
  return a ?? b ?? null;
}

function buildSyncHealth(
  latest: { status: string; finished_at: string | null; started_at: string; error: string | null } | null,
  lastSuccess: { finished_at: string | null; started_at: string } | null,
): SyncHealthStatus {
  const lastSuccessAt = firstNonNull(lastSuccess?.finished_at, lastSuccess?.started_at);
  const lastRunAt = firstNonNull(latest?.finished_at, latest?.started_at);
  const lastRunStatus = latest?.status ?? null;
  const lastRunError = lastRunStatus === "failed" ? firstNonNull(latest?.error, null) : null;
  return {
    lastSuccessAt,
    lastRunStatus,
    lastRunAt,
    lastRunError,
    reason: computeSyncBannerReason({ lastRunStatus, lastSuccessAt, hasAnyRun: Boolean(latest) }),
  };
}

export async function getSyncHealthStatus(): Promise<SyncHealthStatus> {
  try {
    const admin = createAdminClient();
    const [latestRes, successRes] = await Promise.all([
      admin.from("sync_runs").select("status, finished_at, started_at, error").order("started_at", { ascending: false }).limit(1).maybeSingle(),
      admin.from("sync_runs").select("finished_at, started_at").eq("status", "completed").order("started_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    return buildSyncHealth(latestRes.data, successRes.data);
  } catch {
    return { lastSuccessAt: null, lastRunStatus: null, lastRunAt: null, lastRunError: null, reason: "none" };
  }
}
