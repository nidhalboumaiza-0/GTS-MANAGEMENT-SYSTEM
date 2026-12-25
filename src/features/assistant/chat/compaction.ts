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
const BATCH_MAX_CHARS = 24_000;
const SUMMARY_SOFT_MAX_CHARS = 4_000;
const SUMMARY_SHORTEN_THRESHOLD = 7_500;
const COMPACT_LOCK_STALE_MS = 2 * 60 * 1000;
const TOOL_SCHEMA_OVERHEAD_PER_TOOL = 140;

export function estimateFullPromptTokens(params: {
  systemText?: string; toolCount?: number; pinned: PinnedFact[];
  summary: string | null; messages: ChatMessageItem[]; newUserText?: string;
}): number {
  const sysChars = params.systemText?.length ?? 0;
  const msgChars = params.messages.reduce((acc, m) => acc + m.content.length + (m.toolCalls?.length ?? 0) * 40, 0);
  const pinnedChars = params.pinned.reduce((acc, f) => acc + f.label.length + f.value.length + 12, 0);
  const newChars = params.newUserText?.length ?? 0;
  return (params.toolCount ?? 0) * TOOL_SCHEMA_OVERHEAD_PER_TOOL
    + Math.ceil((sysChars + msgChars + pinnedChars + (params.summary?.length ?? 0) + newChars) / 3.8);
}

const COMPACT_SYSTEM_PROMPT = [
  "Summarize the folded older messages of a study-abroad agency chat into concise durable memory.",
  `Target at most ${SUMMARY_SOFT_MAX_CHARS} characters total.`,
  "Keep ALL key facts, source IDs (UUIDs/refs), student choices, dates, amounts (rent, fees, scholarships), decisions, and unconfirmed notes.",
  "NEVER include raw email bodies, passwords, passport numbers, CIN/ID numbers, IBANs, or RIBs.",
  "Never drop facts from the existing summary unless explicitly corrected by newer messages.",
  "Also return proposedPins with exact verbatim values copied word-for-word from MESSAGES TO FOLD (student, task, decision, date, amount, ref).",
].join("\n");

async function acquireCompactLock(admin: SupabaseClient<Database>, threadId: string): Promise<boolean> {
  const staleBefore = new Date(Date.now() - COMPACT_LOCK_STALE_MS).toISOString();
  const { data } = await admin.from("chat_threads")
    .update({ is_compacting: true, compacting_started_at: new Date().toISOString() })
    .eq("id", threadId)
    .or(`is_compacting.eq.false,compacting_started_at.lt.${staleBefore}`)
    .select("id")
    .maybeSingle();
  return Boolean(data);
}

function getUnfoldedMessages(all: ChatMessageItem[], alreadyUntilId: string | null): ChatMessageItem[] {
  if (!alreadyUntilId) return all;
  const idx = all.findIndex((m) => m.id === alreadyUntilId);
  return idx >= 0 ? all.slice(idx + 1) : all;
}

/**
 * A3: Splits messages into batches of ~24,000 chars WITHOUT cutting any message content.
 * Long messages (e.g. rent after character 600) are preserved completely.
 */
export function buildCompactionBatches(toFold: ChatMessageItem[], maxChars = BATCH_MAX_CHARS): string[][] {
  const batches: string[][] = [];
  let current: string[] = [];
  let size = 0;
  for (const m of toFold) {
    const ids = m.toolCalls.flatMap((tc) => tc.entityIds).slice(0, 6);
    const clean = stripSensitiveFromMemory(m.content);
    const line = `${m.role.toUpperCase()}: ${clean}${ids.length ? ` [ids: ${ids.join(",")}]` : ""}`;
    if (current.length > 0 && size + line.length > maxChars) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(line);
    size += line.length;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

function buildCompactPrompt(existingSummary: string | null, foldLines: string[]): string {
  return [
    existingSummary ? `EXISTING SUMMARY:\n${stripSensitiveFromMemory(existingSummary)}\n` : "",
    "MESSAGES TO FOLD:",
    ...foldLines,
  ].filter(Boolean).join("\n");
}

async function runSingleCompactCall(params: {
  prompt: string; userId: string; supabaseForUsage?: SupabaseClient<Database>;
  modelOverride?: LanguageModel; env?: Record<string, string | undefined>;
}) {
  return generateAiStructured({
    feature: "chat_compact", role: "fast", schema: compactionProposalSchema,
    system: COMPACT_SYSTEM_PROMPT, prompt: params.prompt,
    supabase: params.supabaseForUsage, userId: params.userId,
    modelOverride: params.modelOverride, env: params.env, skipQuotaCheck: true,
  });
}

async function summarizeAllBatches(params: {
  existingSummary: string | null; toFold: ChatMessageItem[]; pinned: PinnedFact[];
  userId: string; supabaseForUsage?: SupabaseClient<Database>;
  modelOverride?: LanguageModel; env?: Record<string, string | undefined>;
}): Promise<{ summary: string; pinned: PinnedFact[] }> {
  const batches = buildCompactionBatches(params.toFold);
  let rollingSummary = params.existingSummary ?? "";
  let rollingPins = params.pinned;
  for (const batchLines of batches) {
    const res = await runSingleCompactCall({
      prompt: buildCompactPrompt(rollingSummary || null, batchLines),
      userId: params.userId, supabaseForUsage: params.supabaseForUsage,
      modelOverride: params.modelOverride, env: params.env,
    });
    let nextSummary = stripSensitiveFromMemory(res.object.summary.trim());
    if (!nextSummary) throw new Error("Empty compaction summary");
    if (nextSummary.length > SUMMARY_SHORTEN_THRESHOLD) {
      const shorter = await runSingleCompactCall({
        prompt: `Shorten this summary to under ${SUMMARY_SOFT_MAX_CHARS} characters while keeping every key fact, date, amount, and reference:\n${nextSummary}`,
        userId: params.userId, supabaseForUsage: params.supabaseForUsage,
        modelOverride: params.modelOverride, env: params.env,
      });
      nextSummary = stripSensitiveFromMemory(shorter.object.summary.trim()) || nextSummary;
    }
    rollingSummary = nextSummary;
    rollingPins = filterAndVerifyProposedPins(res.object.proposedPins, params.toFold, rollingPins);
  }
  return { summary: rollingSummary, pinned: rollingPins };
}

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
    const out = await summarizeAllBatches({ existingSummary: params.existingSummary, toFold, pinned: params.pinned, userId: params.userId, supabaseForUsage: params.supabaseForUsage, modelOverride: params.modelOverride, env: params.env });
    const nextUntilId = toFold[toFold.length - 1].id;
    const tokensAfter = estimateFullPromptTokens({ systemText: params.systemText, toolCount: params.toolCount, pinned: out.pinned, summary: out.summary, messages: kept });
    await params.admin.from("chat_threads").update({
      summary: out.summary, summary_until_message_id: nextUntilId,
      pinned: out.pinned as unknown as Database["public"]["Tables"]["chat_threads"]["Update"]["pinned"],
      context_tokens: tokensAfter, last_compacted_at: new Date().toISOString(), is_compacting: false,
    }).eq("id", params.threadId);
    return { foldedCount: toFold.length, keptCount: kept.length, tokensBefore, tokensAfter, tokensSaved: Math.max(0, tokensBefore - tokensAfter), summary: out.summary, summaryUntilMessageId: nextUntilId, pinned: out.pinned };
  } catch (err) {
    return { foldedCount: 0, keptCount: active.length, tokensBefore, tokensAfter: tokensBefore, tokensSaved: 0, summary: params.existingSummary ?? "", summaryUntilMessageId: params.summaryUntilMessageId, pinned: params.pinned, skipped: "failed", error: err instanceof Error ? err.message : "Compaction failed" };
  } finally {
    await params.admin.from("chat_threads").update({ is_compacting: false }).eq("id", params.threadId);
  }
}
