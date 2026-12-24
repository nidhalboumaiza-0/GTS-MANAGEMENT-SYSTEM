import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LanguageModel } from "ai";
import { generateAiText } from "@/lib/ai";
import type { Database } from "@/lib/supabase/database.types";
import type { ChatCompactionResult, ChatMessageItem, PinnedFact } from "./types";

const KEEP_RECENT_MESSAGES = 8;
const COMPACT_LOCK_STALE_MS = 2 * 60 * 1000;

export function estimateTextTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 3.8));
}

export function estimateMessagesTokens(messages: ChatMessageItem[], summary: string | null, pinned: PinnedFact[]): number {
  const msgChars = messages.reduce((acc, m) => acc + m.content.length + (m.toolCalls?.length ?? 0) * 40, 0);
  const pinnedChars = pinned.reduce((acc, f) => acc + f.label.length + f.value.length + 10, 0);
  return Math.ceil((msgChars + pinnedChars + (summary?.length ?? 0)) / 3.8);
}

const COMPACT_SYSTEM_PROMPT = [
  "Summarize the folded older messages of a study-abroad agency chat into concise durable memory.",
  "Keep ALL key facts, source IDs (UUIDs/refs), student choices, dates, amounts, decisions, and unconfirmed notes.",
  "NEVER include raw email bodies, passwords, passport numbers, or bank details.",
  "Never drop facts from the existing summary unless explicitly corrected by newer messages.",
  "Return plain structured bullet points (under 350 words).",
].join("\n");

function buildDeterministicFallbackSummary(existing: string | null, toFold: ChatMessageItem[]): string {
  const lines: string[] = existing?.trim() ? [existing.trim()] : [];
  for (const m of toFold) {
    const clean = m.content.replace(/\s+/g, " ").trim().slice(0, 140);
    if (clean) lines.push(`- ${m.role}: ${clean}`);
  }
  return lines.slice(-24).join("\n");
}

async function acquireCompactLock(admin: SupabaseClient<Database>, threadId: string): Promise<boolean> {
  const staleBefore = new Date(Date.now() - COMPACT_LOCK_STALE_MS).toISOString();
  const { data } = await admin.from("chat_threads").update({ is_compacting: true, compacting_started_at: new Date().toISOString() }).eq("id", threadId).or(`is_compacting.eq.false,compacting_started_at.lt.${staleBefore}`).select("id").maybeSingle();
  return Boolean(data);
}

function splitMessagesForCompaction(all: ChatMessageItem[], alreadyUntilId: string | null): { toFold: ChatMessageItem[]; kept: ChatMessageItem[] } {
  const startIdx = alreadyUntilId ? Math.max(0, all.findIndex((m) => m.id === alreadyUntilId) + 1) : 0;
  const active = all.slice(startIdx);
  if (active.length <= KEEP_RECENT_MESSAGES) return { toFold: [], kept: active };
  const foldCount = active.length - KEEP_RECENT_MESSAGES;
  return { toFold: active.slice(0, foldCount), kept: active.slice(foldCount) };
}

async function summarizeFoldedMessages(params: { existingSummary: string | null; toFold: ChatMessageItem[]; supabaseForUsage?: SupabaseClient<Database>; userId: string; modelOverride?: LanguageModel; env?: Record<string, string | undefined> }): Promise<string> {
  const foldLines = params.toFold.map((m) => {
    const ids = m.toolCalls.flatMap((tc) => tc.entityIds).slice(0, 6);
    return `${m.role.toUpperCase()}: ${m.content.slice(0, 600)}${ids.length ? ` [ids: ${ids.join(",")}]` : ""}`;
  });
  const prompt = [params.existingSummary ? `EXISTING SUMMARY:\n${params.existingSummary}\n` : "", "MESSAGES TO FOLD:", ...foldLines].filter(Boolean).join("\n");
  try {
    const res = await generateAiText({ feature: "chat_compact", role: "fast", system: COMPACT_SYSTEM_PROMPT, prompt, supabase: params.supabaseForUsage, userId: params.userId, modelOverride: params.modelOverride, env: params.env });
    return res.text.trim() || buildDeterministicFallbackSummary(params.existingSummary, params.toFold);
  } catch {
    return buildDeterministicFallbackSummary(params.existingSummary, params.toFold);
  }
}

export async function compactChatThread(params: {
  admin: SupabaseClient<Database>; userId: string; threadId: string; existingSummary: string | null;
  summaryUntilMessageId: string | null; pinned: PinnedFact[]; allMessages: ChatMessageItem[];
  supabaseForUsage?: SupabaseClient<Database>; modelOverride?: LanguageModel; env?: Record<string, string | undefined>; force?: boolean;
}): Promise<ChatCompactionResult> {
  const { toFold, kept } = splitMessagesForCompaction(params.allMessages, params.summaryUntilMessageId);
  const startIdx = params.summaryUntilMessageId ? Math.max(0, params.allMessages.findIndex((m) => m.id === params.summaryUntilMessageId) + 1) : 0;
  const tokensBefore = estimateMessagesTokens(params.allMessages.slice(startIdx), params.existingSummary, params.pinned);
  if (toFold.length === 0) return { foldedCount: 0, keptCount: kept.length, tokensBefore, tokensAfter: tokensBefore, tokensSaved: 0, summary: params.existingSummary ?? "", skipped: "nothing_to_compact" };
  if (!(await acquireCompactLock(params.admin, params.threadId))) return { foldedCount: 0, keptCount: kept.length, tokensBefore, tokensAfter: tokensBefore, tokensSaved: 0, summary: params.existingSummary ?? "", skipped: "busy" };

  try {
    const nextSummary = await summarizeFoldedMessages({ existingSummary: params.existingSummary, toFold, supabaseForUsage: params.supabaseForUsage, userId: params.userId, modelOverride: params.modelOverride, env: params.env });
    const tokensAfter = estimateMessagesTokens(kept, nextSummary, params.pinned);
    await params.admin.from("chat_threads").update({ summary: nextSummary, summary_until_message_id: toFold[toFold.length - 1].id, context_tokens: tokensAfter, last_compacted_at: new Date().toISOString(), is_compacting: false }).eq("id", params.threadId);
    return { foldedCount: toFold.length, keptCount: kept.length, tokensBefore, tokensAfter, tokensSaved: Math.max(0, tokensBefore - tokensAfter), summary: nextSummary };
  } finally {
    await params.admin.from("chat_threads").update({ is_compacting: false }).eq("id", params.threadId);
  }
}
