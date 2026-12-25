import { createAnthropic } from "@ai-sdk/anthropic";
import { createUIMessageStream, createUIMessageStreamResponse, stepCountIs, streamText } from "ai";
import { getOwnedChatThread, listMessagesAfterSummary } from "@/features/assistant/chat/chat-queries";
import { buildSessionChatTools, type ChatToolCollector } from "@/features/assistant/chat/chat-tools";
import { compactChatThread, estimateFullPromptTokens, MAX_UNFOLDED_MESSAGES } from "@/features/assistant/chat/compaction";
import { buildPromptMessagesInCacheOrder, FIXED_ASSISTANT_SYSTEM_INSTRUCTIONS } from "@/features/assistant/chat/prompt-builder";
import { chatRequestSchema } from "@/features/assistant/chat/schemas";
import { getFixedGreetingReply, getFixedRefusalReply, isEmailDraftRequest, runChatScopeGuard } from "@/features/assistant/chat/scope-guard";
import type { ChatCompactionResult, ChatMessageItem, ChatThreadSummary } from "@/features/assistant/chat/types";
import { fillStudentPdfForm } from "@/features/pdf-forms/fill-service";
import {
  checkDailyChatQuota, checkMonthlyAiBudget, getAiChatSettings, getAiModelId, getAnthropicApiKey,
  getAnthropicBaseUrl, recordAiUsage,
} from "@/lib/ai";
import { requireUser, type StaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function readLastStepInputTokens(result: { steps: PromiseLike<Array<{ usage?: { inputTokens?: number } }>> }): Promise<number> {
  try { return (await result.steps).at(-1)?.usage?.inputTokens ?? 0; } catch { return 0; }
}

async function readTotalUsage(result: { totalUsage: PromiseLike<{ inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number } }> }) {
  try { return await result.totalUsage; } catch { return null; }
}
const recentIdempotencyKeys = new Map<string, number>();
const IDEMPOTENCY_TTL_MS = 30_000;

function checkAndRememberIdempotencyKey(userId: string, key?: string): boolean {
  if (!key) return true;
  const now = Date.now();
  for (const [k, exp] of recentIdempotencyKeys) if (exp < now) recentIdempotencyKeys.delete(k);
  const scoped = `${userId}:${key}`;
  if (recentIdempotencyKeys.has(scoped)) return false;
  recentIdempotencyKeys.set(scoped, now + IDEMPOTENCY_TTL_MS);
  return true;
}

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

function classifyStreamError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/429|rate.?limit|quota|overload/i.test(msg)) return "rateLimited";
  if (/budget/i.test(msg)) return "chatPausedBudget";
  return "genericError";
}

function makeSavedItem(savedMsg: { id: string; created_at: string }, threadId: string, safeText: string, collector: ChatToolCollector, isInterrupted: boolean): ChatMessageItem {
  return { id: savedMsg.id, threadId, role: "assistant", content: safeText, toolCalls: collector.traces, sources: collector.sources, cardData: collector.cards, isInterrupted, createdAt: savedMsg.created_at };
}

async function saveAssistantRow(params: {
  admin: ReturnType<typeof createAdminClient>; threadId: string; safeText: string;
  collector: ChatToolCollector; isInterrupted: boolean;
}): Promise<ChatMessageItem | null> {
  const { data: savedMsg } = await params.admin.from("chat_messages").insert({
    thread_id: params.threadId, role: "assistant", content: params.safeText,
    tool_calls: params.collector.traces as unknown as Database["public"]["Tables"]["chat_messages"]["Insert"]["tool_calls"],
    sources: params.collector.sources as unknown as Database["public"]["Tables"]["chat_messages"]["Insert"]["sources"],
    card_data: params.collector.cards.length ? (params.collector.cards as unknown as Database["public"]["Tables"]["chat_messages"]["Insert"]["card_data"]) : null,
    is_interrupted: params.isInterrupted,
  }).select("id, created_at").maybeSingle();
  return savedMsg ? makeSavedItem(savedMsg, params.threadId, params.safeText, params.collector, params.isInterrupted) : null;
}

function computeTurnTokens(params: {
  lastStepInputTokens: number;
  usage: { inputTokens?: number } | null;
  thread: ChatThreadSummary;
  updatedMsgs: ChatMessageItem[];
}): number {
  // A7: Use the LAST step's input tokens for context_tokens (totalUsage double-counts tool steps).
  if (params.lastStepInputTokens > 0) return params.lastStepInputTokens;
  const fallback = params.usage?.inputTokens ?? 0;
  if (fallback > 0) return fallback;
  return estimateFullPromptTokens({ systemText: FIXED_ASSISTANT_SYSTEM_INSTRUCTIONS, toolCount: 18, pinned: params.thread.pinned, summary: params.thread.summary, messages: params.updatedMsgs });
}

async function maybeRunAutoCompaction(params: {
  admin: ReturnType<typeof createAdminClient>; thread: ChatThreadSummary; userId: string;
  estTokens: number; memoryLimitTokens: number; updatedMsgs: ChatMessageItem[]; supabase: StaffSession["supabase"];
}): Promise<ChatCompactionResult | null> {
  if (params.estTokens < params.memoryLimitTokens * 0.7 && params.updatedMsgs.length <= MAX_UNFOLDED_MESSAGES) return null;
  return compactChatThread({
    admin: params.admin, userId: params.userId, threadId: params.thread.id,
    existingSummary: params.thread.summary, summaryUntilMessageId: params.thread.summaryUntilMessageId,
    pinned: params.thread.pinned, allMessages: params.updatedMsgs,
    systemText: FIXED_ASSISTANT_SYSTEM_INSTRUCTIONS, toolCount: 18, supabaseForUsage: params.supabase,
  });
}

async function logChatTurnUsage(userId: string, modelId: string, usage: { inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number } } | null) {
  await recordAiUsage({
    userId, feature: "chat_turn", model: modelId,
    inputTokens: usage?.inputTokens ?? 0, outputTokens: usage?.outputTokens ?? 0,
    cachedTokens: usage?.inputTokenDetails?.cacheReadTokens ?? 0,
  });
}

async function persistAndMaybeCompact(params: {
  admin: ReturnType<typeof createAdminClient>; thread: ChatThreadSummary; userId: string; modelId: string;
  fullText: string; isInterrupted: boolean; hadError: boolean; collector: ChatToolCollector;
  lastStepInputTokens: number;
  usage: { inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number } } | null;
  memoryLimitTokens: number; unfoldedWithUser: ChatMessageItem[]; supabase: StaffSession["supabase"];
  newTitle?: string | null;
}): Promise<{ contextTokens: number; title?: string | null; compaction: ChatCompactionResult | null }> {
  const safeText = params.fullText.trim() || (params.isInterrupted && !params.hadError ? "…" : "");
  if (!safeText && params.hadError) return { contextTokens: params.thread.contextTokens, title: params.newTitle, compaction: null };
  const savedItem = await saveAssistantRow({ admin: params.admin, threadId: params.thread.id, safeText, collector: params.collector, isInterrupted: params.isInterrupted });
  const updatedMsgs = savedItem ? [...params.unfoldedWithUser, savedItem] : params.unfoldedWithUser;
  const estTokens = computeTurnTokens({ lastStepInputTokens: params.lastStepInputTokens, usage: params.usage, thread: params.thread, updatedMsgs });
  await params.admin.from("chat_threads").update({ context_tokens: estTokens, updated_at: new Date().toISOString() }).eq("id", params.thread.id);
  await logChatTurnUsage(params.userId, params.modelId, params.usage);
  const compaction = await maybeRunAutoCompaction({ admin: params.admin, thread: params.thread, userId: params.userId, estTokens, memoryLimitTokens: params.memoryLimitTokens, updatedMsgs, supabase: params.supabase });
  return { contextTokens: compaction && !compaction.skipped ? compaction.tokensAfter : estTokens, title: params.newTitle, compaction };
}

function createChatModelStream(params: {
  session: StaffSession; admin: ReturnType<typeof createAdminClient>; thread: ChatThreadSummary;
  text: string; unfoldedHistory: ChatMessageItem[]; unfoldedWithUser: ChatMessageItem[];
  modelId: string; apiKey: string; abortSignal: AbortSignal; memoryLimitTokens: number; maxTokens: number; newTitle?: string | null;
}) {
  const baseURL = getAnthropicBaseUrl() ?? undefined;
  const provider = createAnthropic({ apiKey: params.apiKey, ...(baseURL ? { baseURL } : {}) });
  // A1: Pass EVERY message after summary_until_message_id (never slice(-24)).
  const built = buildPromptMessagesInCacheOrder({
    pinned: params.thread.pinned, summary: params.thread.summary, recentMessages: params.unfoldedHistory,
    newUserText: params.text, openStudent: params.thread.studentId ? { id: params.thread.studentId, fullName: params.thread.studentName ?? "Student" } : null,
  });
  const collector: ChatToolCollector = { traces: [], sources: [], cards: [] };

  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      execute: async ({ writer }) => {
        const textId = `asst-${Date.now()}`;
        let fullText = ""; let interrupted = false; let streamErrorKey: string | null = null;
        const tools = buildSessionChatTools({ supabase: params.session.supabase, actorUserId: params.session.user.id, collector, fillPdfForm: fillStudentPdfForm, onToolEvent: (toolName, status) => writer.write({ type: "data-tool-status", data: { toolName, status } }) });
        const result = streamText({
          model: provider(params.modelId),
          system: [{ role: "system", content: built.system, providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } } }],
          messages: built.messages, tools, stopWhen: stepCountIs(5), maxOutputTokens: params.maxTokens, abortSignal: params.abortSignal,
          onError: ({ error }) => { streamErrorKey = classifyStreamError(error); },
          // B10: Force final answer on step 5 without hanging on another tool call.
          prepareStep: ({ stepNumber }) => (stepNumber >= 4 ? { toolChoice: "none" as const } : undefined),
        });
        writer.write({ type: "text-start", id: textId });
        try {
          for await (const part of result.fullStream) {
            if (part.type === "text-delta") { fullText += part.text; writer.write({ type: "text-delta", id: textId, delta: part.text }); }
            else if (part.type === "error") { streamErrorKey = classifyStreamError(part.error); }
          }
        } catch { interrupted = true; }
        writer.write({ type: "text-end", id: textId });
        if (streamErrorKey) writer.write({ type: "data-error", data: { errorKey: streamErrorKey } });
        if (collector.sources.length > 0) writer.write({ type: "data-sources", data: collector.sources });
        if (collector.cards.length > 0) writer.write({ type: "data-cards", data: collector.cards });
        const totalUsage = await readTotalUsage(result);
        const lastStepInputTokens = await readLastStepInputTokens(result);
        const meta = await persistAndMaybeCompact({ admin: params.admin, thread: params.thread, userId: params.session.user.id, modelId: params.modelId, fullText, isInterrupted: interrupted || params.abortSignal.aborted, hadError: Boolean(streamErrorKey), collector, lastStepInputTokens, usage: totalUsage, memoryLimitTokens: params.memoryLimitTokens, unfoldedWithUser: params.unfoldedWithUser, supabase: params.session.supabase, newTitle: params.newTitle });
        writer.write({ type: "data-meta", data: meta });
      },
    }),
  });
}

async function resolveChatRequestContext(request: Request) {
  const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return { error: Response.json({ errorKey: "invalidInput" }, { status: 400 }) };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  if (!checkAndRememberIdempotencyKey(session.user.id, parsed.data.idempotencyKey)) {
    return { error: Response.json({ errorKey: "duplicateRequest" }, { status: 409 }) };
  }
  const thread = await getOwnedChatThread(session.supabase, session.user.id, parsed.data.threadId);
  if (!thread) return { error: Response.json({ errorKey: "forbidden" }, { status: 403 }) };
  const limitErr = await runBudgetAndQuotaChecks(session);
  if (limitErr) return { error: Response.json({ errorKey: limitErr.errorKey }, { status: limitErr.status }) };
  const apiKey = getAnthropicApiKey();
  const isDraft = isEmailDraftRequest(parsed.data.text);
  const modelId = getAiModelId(isDraft ? "strong" : "fast") ?? getAiModelId("fast");
  if (!apiKey || !modelId) return { error: Response.json({ errorKey: "aiNotConfigured" }, { status: 503 }) };
  return { session, thread, text: parsed.data.text, locale: parsed.data.locale, retry: Boolean(parsed.data.retry), apiKey, isDraft, modelId };
}

async function prepareTurnMessages(params: {
  admin: ReturnType<typeof createAdminClient>; thread: ChatThreadSummary;
  unfolded: ChatMessageItem[]; text: string; retry: boolean;
}) {
  if (params.retry) {
    const trimmedHistory = params.unfolded.at(-1)?.role === "user" ? params.unfolded.slice(0, -1) : params.unfolded;
    return { unfoldedHistory: trimmedHistory, unfoldedWithUser: params.unfolded, newTitle: null as string | null };
  }
  const { data: userRow } = await params.admin.from("chat_messages").insert({ thread_id: params.thread.id, role: "user", content: params.text }).select("id, created_at").maybeSingle();
  const nextWithUser = userRow
    ? [...params.unfolded, { id: userRow.id, threadId: params.thread.id, role: "user" as const, content: params.text, toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: userRow.created_at }]
    : params.unfolded;
  let newTitle: string | null = null;
  if (params.unfolded.length === 0 && !params.thread.summary) {
    newTitle = params.text.slice(0, 64);
    await params.admin.from("chat_threads").update({ title: newTitle, updated_at: new Date().toISOString() }).eq("id", params.thread.id);
  }
  return { unfoldedHistory: params.unfolded, unfoldedWithUser: nextWithUser, newTitle };
}

export async function POST(request: Request) {
  const ctx = await resolveChatRequestContext(request);
  if ("error" in ctx) return ctx.error;
  const admin = createAdminClient();
  const unfolded = await listMessagesAfterSummary(ctx.session.supabase, ctx.thread.id, ctx.thread.summaryUntilMessageId);
  const lastUserMsg = [...unfolded].reverse().find((m) => m.role === "user")?.content ?? null;
  const turn = await prepareTurnMessages({ admin, thread: ctx.thread, unfolded, text: ctx.text, retry: ctx.retry });

  const guard = await runChatScopeGuard({ text: ctx.text, previousUserText: lastUserMsg, supabase: ctx.session.supabase, userId: ctx.session.user.id });
  if (guard.decision === "greeting") return streamFixedReply({ threadId: ctx.thread.id, reply: getFixedGreetingReply(ctx.locale), admin, userId: ctx.session.user.id, modelId: ctx.modelId });
  if (guard.decision === "off_topic") return streamFixedReply({ threadId: ctx.thread.id, reply: getFixedRefusalReply(ctx.locale), admin, offTopic: true, userId: ctx.session.user.id, modelId: ctx.modelId });

  const settings = await getAiChatSettings(ctx.session.supabase);
  return createChatModelStream({ session: ctx.session, admin, thread: ctx.thread, text: ctx.text, unfoldedHistory: turn.unfoldedHistory, unfoldedWithUser: turn.unfoldedWithUser, modelId: ctx.modelId, apiKey: ctx.apiKey, abortSignal: request.signal, memoryLimitTokens: settings.memoryLimitTokens, maxTokens: ctx.isDraft ? settings.maxDraftTokens : settings.maxAnswerTokens, newTitle: turn.newTitle });
}
