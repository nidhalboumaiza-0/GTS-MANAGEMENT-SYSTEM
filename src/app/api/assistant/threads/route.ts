import { NextResponse } from "next/server";
import { listUserChatThreads } from "@/features/assistant/chat/chat-queries";
import { getAiChatSettings, getAiMonthlyBudgetStatus, isAiConfigured, isOfficialAnthropicBaseUrl, isSttConfigured } from "@/lib/ai";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await requireUser({ locale: "fr", mode: "action" });
  const q = new URL(request.url).searchParams.get("q") ?? undefined;
  const [threads, settings, budget] = await Promise.all([
    listUserChatThreads(session.supabase, session.user.id, q, 40),
    getAiChatSettings(session.supabase),
    getAiMonthlyBudgetStatus(session.supabase),
  ]);
  return NextResponse.json({
    threads,
    settings,
    budget,
    aiConfigured: isAiConfigured(),
    sttConfigured: isSttConfigured(),
    isTestAiProxy: !isOfficialAnthropicBaseUrl(),
  }, { headers: { "Cache-Control": "no-store" } });
}
