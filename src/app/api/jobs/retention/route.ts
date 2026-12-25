import { NextResponse } from "next/server";
import { runEmailRetentionJob } from "@/features/emails/retention";
import { authorizeCronRequest } from "@/lib/cron/auth";
import { createSupabaseJobLockBackend, withJobLock } from "@/lib/cron/job-lock";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleRetentionRequest(request: Request) {
  const denied = authorizeCronRequest(request);
  if (denied) return denied;

  const url = new URL(request.url);
  // Safe default: dryRun=true unless explicitly invoked with ?dryRun=0 after owner approval of the decision rule.
  const dryRun = url.searchParams.get("dryRun") !== "0";
  const admin = createAdminClient();
  const locked = await withJobLock({
    backend: createSupabaseJobLockBackend(admin),
    jobName: "retention",
    ttlSeconds: 180,
    run: () => runEmailRetentionJob({ admin, dryRun }),
  });

  if (!locked.acquired) {
    return NextResponse.json({ ok: true, skipped: "already_running" });
  }
  return NextResponse.json({ ok: true, ...locked.result });
}

export async function GET(request: Request) {
  return handleRetentionRequest(request);
}

export async function POST(request: Request) {
  return handleRetentionRequest(request);
}
