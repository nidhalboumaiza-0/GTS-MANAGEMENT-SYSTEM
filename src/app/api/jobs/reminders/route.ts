import { NextResponse } from "next/server";
import { runRemindersAndDigestJob } from "@/features/emails/ai/reminders-job";
import { authorizeCronRequest } from "@/lib/cron/auth";
import { createSupabaseJobLockBackend, withJobLock } from "@/lib/cron/job-lock";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleRemindersRequest(request: Request) {
  const denied = authorizeCronRequest(request);
  if (denied) return denied;

  const admin = createAdminClient();
  const locked = await withJobLock({
    backend: createSupabaseJobLockBackend(admin),
    jobName: "reminders",
    ttlSeconds: 180,
    run: () => runRemindersAndDigestJob({ admin }),
  });

  if (!locked.acquired) {
    return NextResponse.json({ ok: true, skipped: "already_running" });
  }
  return NextResponse.json({ ok: true, ...locked.result });
}

export async function GET(request: Request) {
  return handleRemindersRequest(request);
}

export async function POST(request: Request) {
  return handleRemindersRequest(request);
}
