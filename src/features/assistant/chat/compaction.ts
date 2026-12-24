import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LanguageModel } from "ai";
import { generateAiStructured } from "@/lib/ai";
import type { Database } from "@/lib/supabase/database.types";
import { filterAndVerifyProposedPins, stripSensitiveFromMemory } from "./redact-sensitive";
import { compactionProposalSchema } from "./schemas";
import type { ChatCompactionResult, ChatMessageItem, PinnedFact } from "./types";

export const KEEP_RECENT_MESSAGES = 8;
export const MAX_UNFOLDED_MESSAGES = 24;
const COMPACT_LOCK_STALE_MS = 2 * 60 * 1000;
const TOOL_SCHEMA_OVERHEAD_PER_TOOL = 140;

export function estimateTextTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 3.8));
}

export function estimateFullPromptTokens(params: {
  systemText?: string;
  toolCount?: number;
  pinned: PinnedFact[];
  summary: string | null;
  messages: ChatMessageItem[];
  newUserText?: string;
}): number {
  const sysChars = params.systemText?.length ?? 0;
  const msgChars = params.messages.reduce((acc, m) => acc + m.content.length + (m.toolCalls?.length ?? 0) * 40, 0);
  const pinnedChars = params.pinned.reduce((acc, f) => acc + f.label.length + f.value.length + 12, 0);
  const newChars = params.newUserText?.length ?? 0;
  const toolTokens = (params.toolCount ?? 0) * TOOL_SCHEMA_OVERHEAD_PER_TOOL;
  return toolTokens + Math.ceil((sysChars + msgChars + pinnedChars + (params.summary?.length ?? 0) + newChars) / 3.8);
}

const COMPACT_SYSTEM_PROMPT = [
  "Summarize the folded older messages of a study-abroad agency chat into concise durable memory.",
  "Keep ALL key facts, source IDs (UUIDs/refs), student choices, dates, amounts, decisions, and unconfirmed notes.",
  "NEVER include raw email bodies, passwords, passport numbers, CIN/ID numbers, or bank details.",
  "Never drop facts from the existing summary unless explicitly corrected by newer messages.",
  "Also return proposedPins with exact verbatim values copied word-for-word from MESSAGES TO FOLD (student, task, decision, date, amount, ref).",
].join("\n");

async function acquireCompactLock(admin: SupabaseClient<Database>, threadId: string): Promise<boolean> {
  const staleBefore = new Date(Date.now() - COMPACT_LOCK_STALE_MS).toISOString();
  const { data } = await admin.from("chat_threads").update({ is_compacting: true, compacting_started_at: new Date().toISOString() }).eq("id", threadId).or(`is_compacting.eq.false,compacting_started_at.lt.${staleBefore}`).select("id").maybeSingle();
  return Boolean(data);
}

function getUnfoldedMessages(all: ChatMessageItem[], alreadyUntilId: string | null): ChatMessageItem[] {
  if (!alreadyUntilId) return all;
  const idx = all.findIndex((m) => m.id === alreadyUntilId);
  return idx >= 0 ? all.slice(idx + 1) : all;
}

function buildCompactPrompt(existingSummary: string | null, toFold: ChatMessageItem[]): string {
  const foldLines = toFold.map((m) => {
    const ids = m.toolCalls.flatMap((tc) => tc.entityIds).slice(0, 6);
    const clean = stripSensitiveFromMemory(m.content).slice(0, 600);
    return `${m.role.toUpperCase()}: ${clean}${ids.length ? ` [ids: ${ids.join(",")}]` : ""}`;
  });
  return [existingSummary ? `EXISTING SUMMARY:\n${stripSensitiveFromMemory(existingSummary)}\n` : "", "MESSAGES TO FOLD:", ...foldLines].filter(Boolean).join("\n");
}

/**
 * A1, A3, A4: Incremental rolling compaction.
 * - On AI failure: keeps old summary untouched, folds NOTHING, returns `skipped: "failed"` + error.
 * - Strips passport numbers, CIN/ID numbers, passwords, and IBANs in code before storing.
 * - Never deletes original messages from DB.
 */
export async function compactChatThread(params: {
  admin: SupabaseClient<Database>; userId: string; threadId: string; existingSummary: string | null;
  summaryUntilMessageId: string | null; pinned: PinnedFact[]; allMessages: ChatMessageItem[];
  systemText?: string; toolCount?: number;
  supabaseForUsage?: SupabaseClient<Database>; modelOverride?: LanguageModel; env?: Record<string, string | undefined>;
}): Promise<ChatCompactionResult> {
  const active = getUnfoldedMessages(params.allMessages, params.summaryUntilMessageId);
  const tokensBefore = estimateFullPromptTokens({ systemText: params.systemText, toolCount: params.toolCount, pinned: params.pinned, summary: params.existingSummary, messages: active });
  if (active.length <= KEEP_RECENT_MESSAGES) {
    return { foldedCount: 0, keptCount: active.length, tokensBefore, tokensAfter: tokensBefore, tokensSaved: 0, summary: params.existingSummary ?? "", summaryUntilMessageId: params.summaryUntilMessageId, pinned: params.pinned, skipped: "nothing_to_compact" };
  }
  if (!(await acquireCompactLock(params.admin, params.threadId))) {
    return { foldedCount: 0, keptCount: active.length, tokensBefore, tokensAfter: tokensBefore, tokensSaved: 0, summary: params.existingSummary ?? "", summaryUntilMessageId: params.summaryUntilMessageId, pinned: params.pinned, skipped: "busy" };
  }

  const foldCount = active.length - KEEP_RECENT_MESSAGES;
  const toFold = active.slice(0, foldCount);
  const kept = active.slice(foldCount);
  try {
    const res = await generateAiStructured({
      feature: "chat_compact", role: "fast", schema: compactionProposalSchema,
      system: COMPACT_SYSTEM_PROMPT, prompt: buildCompactPrompt(params.existingSummary, toFold),
      supabase: params.supabaseForUsage, userId: params.userId,
      modelOverride: params.modelOverride, env: params.env, skipQuotaCheck: true,
    });
    const nextSummary = stripSensitiveFromMemory(res.object.summary.trim());
    if (!nextSummary) throw new Error("Empty compaction summary");
    const nextPinned = filterAndVerifyProposedPins(res.object.proposedPins, toFold, params.pinned);
    const nextUntilId = toFold[toFold.length - 1].id;
    const tokensAfter = estimateFullPromptTokens({ systemText: params.systemText, toolCount: params.toolCount, pinned: nextPinned, summary: nextSummary, messages: kept });
    await params.admin.from("chat_threads").update({
      summary: nextSummary, summary_until_message_id: nextUntilId,
      pinned: nextPinned as unknown as Database["public"]["Tables"]["chat_threads"]["Update"]["pinned"],
      context_tokens: tokensAfter, last_compacted_at: new Date().toISOString(), is_compacting: false,
    }).eq("id", params.threadId);
    return { foldedCount: toFold.length, keptCount: kept.length, tokensBefore, tokensAfter, tokensSaved: Math.max(0, tokensBefore - tokensAfter), summary: nextSummary, summaryUntilMessageId: nextUntilId, pinned: nextPinned };
  } catch (err) {
    // A3: Keep old summary, fold nothing, report failure honestly.
    return { foldedCount: 0, keptCount: active.length, tokensBefore, tokensAfter: tokensBefore, tokensSaved: 0, summary: params.existingSummary ?? "", summaryUntilMessageId: params.summaryUntilMessageId, pinned: params.pinned, skipped: "failed", error: err instanceof Error ? err.message : "Compaction failed" };
  } finally {
    await params.admin.from("chat_threads").update({ is_compacting: false }).eq("id", params.threadId);
  }
}
