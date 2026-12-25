import { NextResponse } from "next/server";
import { retryPendingNotesBuilds } from "@/features/assistant/notes-builder";
import { classifyPendingMatchedEmails } from "@/features/emails/ai/classify-job";
import { matchPendingUnmatchedEmails } from "@/features/emails/ai/match-job";
import { runEmailSync } from "@/features/emails/sync";
import { authorizeCronRequest } from "@/lib/cron/auth";
import { createSupabaseJobLockBackend, withJobLock } from "@/lib/cron/job-lock";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const SYNC_TIME_BUDGET_MS = 240_000;
const SYNC_LOCK_TTL_SECONDS = 360;

async function handleSyncRequest(request: Request) {
  const denied = authorizeCronRequest(request);
  if (denied) return denied;

  const admin = createAdminClient();
  const deadlineMs = Date.now() + SYNC_TIME_BUDGET_MS;
  const locked = await withJobLock({
    backend: createSupabaseJobLockBackend(admin),
    jobName: "email-sync",
    ttlSeconds: SYNC_LOCK_TTL_SECONDS,
    run: async () => {
      const syncResult = await runEmailSync({ triggeredByUserId: null, deadlineMs });
      const matchResult = Date.now() < deadlineMs
        ? await matchPendingUnmatchedEmails({ deadlineMs })
        : { processed: 0, autoLinked: 0, withCandidates: 0, noMatch: 0, failed: 0, pausedByBudget: false, notConfigured: false };
      const classifyResult = Date.now() < deadlineMs
        ? await classifyPendingMatchedEmails({ deadlineMs })
        : { processed: 0, autoApplied: 0, toCheck: 0, failed: 0, pausedByBudget: false, notConfigured: false };
      const notesRetry = classifyResult.pausedByBudget || classifyResult.notConfigured || Date.now() >= deadlineMs
        ? []
        : await retryPendingNotesBuilds({ admin, limit: 5 });

      if (syncResult.runId && classifyResult.processed > 0) {
        await admin
          .from("sync_runs")
          .update({
            summarised: classifyResult.processed,
            failed: syncResult.failed + matchResult.failed + classifyResult.failed,
          })
          .eq("id", syncResult.runId);
      }

      return {
        ok: syncResult.status !== "failed",
        ...syncResult,
        matching: matchResult,
        classification: classifyResult,
        notesRetryCount: notesRetry.filter((r) => r.status === "updated").length,
      };
    },
  });

  if (!locked.acquired) {
    return NextResponse.json({ ok: true, skipped: "already_running" });
  }
  return NextResponse.json(locked.result);
}

export async function GET(request: Request) {
  return handleSyncRequest(request);
}

export async function POST(request: Request) {
  return handleSyncRequest(request);
}
