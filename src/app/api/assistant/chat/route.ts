import { createAnthropic } from "@ai-sdk/anthropic";
import { createUIMessageStream, createUIMessageStreamResponse, stepCountIs, streamText } from "ai";
import { getOwnedChatThread, listThreadMessagesPaginated } from "@/features/assistant/chat/chat-queries";
import { fillStudentPdfForm } from "@/features/pdf-forms/fill-service";
import { buildSessionChatTools, type ChatToolCollector } from "@/features/assistant/chat/chat-tools";
import { compactChatThread, estimateMessagesTokens } from "@/features/assistant/chat/compaction";
import { buildPromptMessagesInCacheOrder } from "@/features/assistant/chat/prompt-builder";
import { chatRequestSchema } from "@/features/assistant/chat/schemas";
import { getFixedGreetingReply, getFixedRefusalReply, isEmailDraftRequest, runChatScopeGuard } from "@/features/assistant/chat/scope-guard";
import type { ChatMessageItem, ChatThreadSummary } from "@/features/assistant/chat/types";
import {
  checkDailyChatQuota, checkMonthlyAiBudget, getAiChatSettings, getAiModelId, getAnthropicApiKey,
  getAnthropicBaseUrl, recordAiUsage,
} from "@/lib/ai";
import { requireUser, type StaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function streamFixedReply(params: { threadId: string; reply: string; admin: ReturnType<typeof createAdminClient>; offTopic?: boolean; userId: string; modelId: string }) {
  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      execute: async ({ writer }) => {
        const textId = `fixed-${Date.now()}`;
        writer.write({ type: "text-start", id: textId });
        writer.write({ type: "text-delta", id: textId, delta: params.reply });
        writer.write({ type: "text-end", id: textId });
        await params.admin.from("chat_messages").insert({ thread_id: params.threadId, role: "assistant", content: params.reply });
        if (params.offTopic) await recordAiUsage({ userId: params.userId, feature: "chat_off_topic", model: params.modelId, inputTokens: 0, outputTokens: 0, offTopic: true });
      },
    }),
  });
}

async function runBudgetAndQuotaChecks(session: StaffSession) {
  try { await checkMonthlyAiBudget(session.supabase, { forChat: true }); } catch { return { status: 429, errorKey: "chatPausedBudget" as const }; }
  try { await checkDailyChatQuota(session.supabase, session.user.id); } catch { return { status: 429, errorKey: "chatDailyLimit" as const }; }
  return null;
}

function getRecentForPrompt(allMessages: ChatMessageItem[], untilId: string | null): ChatMessageItem[] {
  if (!untilId) return allMessages.slice(-24);
  const idx = allMessages.findIndex((m) => m.id === untilId);
  return idx >= 0 ? allMessages.slice(idx + 1) : allMessages.slice(-24);
}

function buildAssistantHistoryItem(savedMsg: { id: string; created_at: string } | null, threadId: string, safeText: string, collector: ChatToolCollector, isInterrupted: boolean, allMessages: ChatMessageItem[]): ChatMessageItem[] {
  if (!savedMsg) return allMessages;
  return [...allMessages, { id: savedMsg.id, threadId, role: "assistant", content: safeText, toolCalls: collector.traces, sources: collector.sources, cardData: collector.pdfCards, isInterrupted, createdAt: savedMsg.created_at }];
}

async function persistAssistantTurn(params: {
  admin: ReturnType<typeof createAdminClient>; thread: ChatThreadSummary; userId: string; modelId: string;
  fullText: string; isInterrupted: boolean; collector: ChatToolCollector;
  usage: { inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number } } | null;
  memoryLimitTokens: number; allMessages: ChatMessageItem[]; supabase: StaffSession["supabase"];
}) {
  const safeText = params.fullText.trim() || (params.isInterrupted ? "…" : "");
  const { data: savedMsg } = await params.admin.from("chat_messages").insert({
    thread_id: params.thread.id, role: "assistant", content: safeText,
    tool_calls: params.collector.traces as unknown as Database["public"]["Tables"]["chat_messages"]["Insert"]["tool_calls"],
    sources: params.collector.sources as unknown as Database["public"]["Tables"]["chat_messages"]["Insert"]["sources"],
    card_data: params.collector.pdfCards.length ? (params.collector.pdfCards as unknown as Database["public"]["Tables"]["chat_messages"]["Insert"]["card_data"]) : null,
    is_interrupted: params.isInterrupted,
  }).select("id, created_at").maybeSingle();

  const updatedMsgs = buildAssistantHistoryItem(savedMsg, params.thread.id, safeText, params.collector, params.isInterrupted, params.allMessages);
  const estTokens = estimateMessagesTokens(getRecentForPrompt(updatedMsgs, params.thread.summaryUntilMessageId), params.thread.summary, params.thread.pinned);
  await params.admin.from("chat_threads").update({ context_tokens: estTokens, updated_at: new Date().toISOString() }).eq("id", params.thread.id);
  await recordAiUsage({ userId: params.userId, feature: "chat_turn", model: params.modelId, inputTokens: params.usage?.inputTokens ?? 0, outputTokens: params.usage?.outputTokens ?? 0, cachedTokens: params.usage?.inputTokenDetails?.cacheReadTokens ?? 0 });
  if (estTokens >= params.memoryLimitTokens * 0.7) {
    await compactChatThread({ admin: params.admin, userId: params.userId, threadId: params.thread.id, existingSummary: params.thread.summary, summaryUntilMessageId: params.thread.summaryUntilMessageId, pinned: params.thread.pinned, allMessages: updatedMsgs, supabaseForUsage: params.supabase });
  }
}

function createChatModelStream(params: { session: StaffSession; admin: ReturnType<typeof createAdminClient>; thread: ChatThreadSummary; text: string; previousMsgs: ChatMessageItem[]; modelId: string; apiKey: string; isDraft: boolean; abortSignal: AbortSignal; memoryLimitTokens: number; maxTokens: number }) {
  const baseURL = getAnthropicBaseUrl() ?? undefined;
  const provider = createAnthropic({ apiKey: params.apiKey, ...(baseURL ? { baseURL } : {}) });
  const built = buildPromptMessagesInCacheOrder({ pinned: params.thread.pinned, summary: params.thread.summary, recentMessages: getRecentForPrompt(params.previousMsgs, params.thread.summaryUntilMessageId), newUserText: params.text, openStudent: params.thread.studentId ? { id: params.thread.studentId, fullName: params.thread.studentName ?? "Student" } : null });
  const collector: ChatToolCollector = { traces: [], sources: [], pdfCards: [] };

  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      execute: async ({ writer }) => {
        const textId = `asst-${Date.now()}`;
        let fullText = ""; let interrupted = false;
        const tools = buildSessionChatTools({ supabase: params.session.supabase, actorUserId: params.session.user.id, collector, fillPdfForm: fillStudentPdfForm, onToolEvent: (toolName, status) => writer.write({ type: "data-tool-status", data: { toolName, status } }) });
        const result = streamText({ model: provider(params.modelId), system: [{ role: "system", content: built.system, providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } } }], messages: built.messages, tools, stopWhen: stepCountIs(5), maxOutputTokens: params.maxTokens, abortSignal: params.abortSignal });
        writer.write({ type: "text-start", id: textId });
        try { for await (const delta of result.textStream) { fullText += delta; writer.write({ type: "text-delta", id: textId, delta }); } } catch { interrupted = true; }
        writer.write({ type: "text-end", id: textId });
        if (collector.sources.length > 0) writer.write({ type: "data-sources", data: collector.sources });
        if (collector.pdfCards.length > 0) writer.write({ type: "data-cards", data: collector.pdfCards });
        let totalUsage: { inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number } } | null = null;
        try { totalUsage = await result.totalUsage; } catch { totalUsage = null; }
        await persistAssistantTurn({ admin: params.admin, thread: params.thread, userId: params.session.user.id, modelId: params.modelId, fullText, isInterrupted: interrupted || params.abortSignal.aborted, collector, usage: totalUsage, memoryLimitTokens: params.memoryLimitTokens, allMessages: params.previousMsgs, supabase: params.session.supabase });
      },
    }),
  });
}

async function resolveChatRequestContext(request: Request) {
  const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return { error: Response.json({ errorKey: "invalidInput" }, { status: 400 }) };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const thread = await getOwnedChatThread(session.supabase, session.user.id, parsed.data.threadId);
  if (!thread) return { error: Response.json({ errorKey: "forbidden" }, { status: 403 }) };
  const limitErr = await runBudgetAndQuotaChecks(session);
  if (limitErr) return { error: Response.json({ errorKey: limitErr.errorKey }, { status: limitErr.status }) };
  const apiKey = getAnthropicApiKey();
  const isDraft = isEmailDraftRequest(parsed.data.text);
  const modelId = getAiModelId(isDraft ? "strong" : "fast") ?? getAiModelId("fast");
  if (!apiKey || !modelId) return { error: Response.json({ errorKey: "aiNotConfigured" }, { status: 503 }) };
  return { session, thread, text: parsed.data.text, locale: parsed.data.locale, apiKey, isDraft, modelId };
}

export async function POST(request: Request) {
  const ctx = await resolveChatRequestContext(request);
  if ("error" in ctx) return ctx.error;
  const admin = createAdminClient();
  const previousMsgs = await listThreadMessagesPaginated(ctx.session.supabase, ctx.thread.id, 150);
  const lastUserMsg = [...previousMsgs].reverse().find((m) => m.role === "user")?.content ?? null;
  await admin.from("chat_messages").insert({ thread_id: ctx.thread.id, role: "user", content: ctx.text });
  if (previousMsgs.length === 0) await admin.from("chat_threads").update({ title: ctx.text.slice(0, 64), updated_at: new Date().toISOString() }).eq("id", ctx.thread.id);

  const guard = await runChatScopeGuard({ text: ctx.text, previousUserText: lastUserMsg, supabase: ctx.session.supabase, userId: ctx.session.user.id });
  if (guard.decision === "greeting") return streamFixedReply({ threadId: ctx.thread.id, reply: getFixedGreetingReply(ctx.locale), admin, userId: ctx.session.user.id, modelId: ctx.modelId });
  if (guard.decision === "off_topic") return streamFixedReply({ threadId: ctx.thread.id, reply: getFixedRefusalReply(ctx.locale), admin, offTopic: true, userId: ctx.session.user.id, modelId: ctx.modelId });

  const settings = await getAiChatSettings(ctx.session.supabase);
  return createChatModelStream({ session: ctx.session, admin, thread: ctx.thread, text: ctx.text, previousMsgs, modelId: ctx.modelId, apiKey: ctx.apiKey, isDraft: ctx.isDraft, abortSignal: request.signal, memoryLimitTokens: settings.memoryLimitTokens, maxTokens: ctx.isDraft ? settings.maxDraftTokens : settings.maxAnswerTokens });
}
