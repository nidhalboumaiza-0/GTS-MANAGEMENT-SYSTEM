import { NextResponse } from "next/server";
import { runRemindersAndDigestJob } from "@/features/emails/ai/reminders-job";
import { authorizeCronRequest } from "@/lib/cron/auth";

export const dynamic = "force-dynamic";

async function handleRemindersRequest(request: Request) {
  const denied = authorizeCronRequest(request);
  if (denied) return denied;

  const result = await runRemindersAndDigestJob();
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(request: Request) {
  return handleRemindersRequest(request);
}

export async function POST(request: Request) {
  return handleRemindersRequest(request);
}
