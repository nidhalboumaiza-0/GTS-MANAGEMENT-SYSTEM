import { NextResponse } from "next/server";
import { retryPendingNotesBuilds } from "@/features/assistant/notes-builder";
import { classifyPendingMatchedEmails } from "@/features/emails/ai/classify-job";
import { matchPendingUnmatchedEmails } from "@/features/emails/ai/match-job";
import { runEmailSync } from "@/features/emails/sync";
import { authorizeCronRequest } from "@/lib/cron/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function handleSyncRequest(request: Request) {
  const denied = authorizeCronRequest(request);
  if (denied) return denied;

  const admin = createAdminClient();
  const syncResult = await runEmailSync({ triggeredByUserId: null });
  const matchResult = await matchPendingUnmatchedEmails();
  const classifyResult = await classifyPendingMatchedEmails();
  const notesRetry = classifyResult.pausedByBudget || classifyResult.notConfigured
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

  return NextResponse.json({
    ok: syncResult.status !== "failed",
    ...syncResult,
    matching: matchResult,
    classification: classifyResult,
    notesRetryCount: notesRetry.filter((r) => r.status === "updated").length,
  });
}

export async function GET(request: Request) {
  return handleSyncRequest(request);
}

export async function POST(request: Request) {
  return handleSyncRequest(request);
}
