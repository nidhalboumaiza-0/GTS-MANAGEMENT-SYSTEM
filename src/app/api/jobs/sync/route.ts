import { NextResponse } from "next/server";
import { classifyPendingMatchedEmails } from "@/features/emails/ai/classify-job";
import { matchPendingUnmatchedEmails } from "@/features/emails/ai/match-job";
import { runEmailSync } from "@/features/emails/sync";
import { authorizeCronRequest } from "@/lib/cron/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function handleSyncRequest(request: Request) {
  const denied = authorizeCronRequest(request);
  if (denied) return denied;

  const syncResult = await runEmailSync({ triggeredByUserId: null });
  const matchResult = await matchPendingUnmatchedEmails();
  const classifyResult = await classifyPendingMatchedEmails();

  if (syncResult.runId && classifyResult.processed > 0) {
    const admin = createAdminClient();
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
  });
}

export async function GET(request: Request) {
  return handleSyncRequest(request);
}

export async function POST(request: Request) {
  return handleSyncRequest(request);
}
