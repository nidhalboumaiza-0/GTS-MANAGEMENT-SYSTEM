import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { AiBudgetPausedError, AiDailyLimitError } from "./errors";
import { estimateAiCostUsd } from "./pricing";

export const DEFAULT_AI_DAILY_LIMIT = 50;
export const DEFAULT_AI_MONTHLY_BUDGET_USD = 10;
export const DEFAULT_AI_CHAT_DAILY_LIMIT = 60;
export const DEFAULT_AI_VOICE_DAILY_LIMIT = 40;
export const DEFAULT_AI_CHAT_MAX_ANSWER_TOKENS = 800;
export const DEFAULT_AI_CHAT_MAX_DRAFT_TOKENS = 1500;
export const DEFAULT_AI_CHAT_MEMORY_LIMIT_TOKENS = 30_000;
export const MAX_AI_CHAT_MEMORY_LIMIT_TOKENS = 100_000;

export interface AiChatSettings {
  dailyLimit: number;
  maxAnswerTokens: number;
  maxDraftTokens: number;
  memoryLimitTokens: number;
}

export interface AiMonthlyBudgetStatus {
  monthStart: string;
  budgetUsd: number;
  spentUsd: number;
  callsCount: number;
  percentUsed: number;
  isWarning80: boolean;
  isChatPaused90: boolean;
  isPaused100: boolean;
}

export function getTunisDayStartIso(now: Date = new Date()): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return new Date(`${datePart}T00:00:00+01:00`).toISOString();
}

export function getTunisMonthStartIso(now: Date = new Date()): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [year, month] = datePart.split("-");
  return new Date(`${year}-${month}-01T00:00:00+01:00`).toISOString();
}

function parseIntSetting(raw: unknown, fallback: number, min = 1, max = 1_000_000): number {
  const num = typeof raw === "number" ? raw : typeof raw === "string" ? Number.parseInt(raw, 10) : NaN;
  if (!Number.isFinite(num) || num < min) return fallback;
  return Math.min(max, Math.trunc(num));
}

export function parseDailyLimitValue(raw: unknown): number {
  return parseIntSetting(raw, DEFAULT_AI_DAILY_LIMIT, 1, 10_000);
}

export function parseMonthlyBudgetValue(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) return raw;
  if (typeof raw === "string") {
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return DEFAULT_AI_MONTHLY_BUDGET_USD;
}

export function computeBudgetThresholds(spentUsd: number, budgetUsd: number) {
  const safeSpent = Math.max(0, spentUsd);
  const safeBudget = Math.max(0, budgetUsd);
  const percentUsed = safeBudget <= 0 ? 100 : Math.round((safeSpent / safeBudget) * 1000) / 10;
  return {
    percentUsed,
    isWarning80: percentUsed >= 80,
    isChatPaused90: percentUsed >= 90,
    isPaused100: percentUsed >= 100,
  };
}

export async function getAiDailyLimit(supabase: SupabaseClient<Database>): Promise<number> {
  const { data } = await supabase.from("app_settings").select("value").eq("key", "ai_daily_limit_per_user").maybeSingle();
  return parseDailyLimitValue(data?.value);
}

export async function getAiChatSettings(supabase: SupabaseClient<Database>): Promise<AiChatSettings> {
  const { data } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", [
      "ai_chat_daily_limit_per_user",
      "ai_chat_max_answer_tokens",
      "ai_chat_max_draft_tokens",
      "ai_chat_memory_limit_tokens",
    ]);
  const map = new Map((data ?? []).map((r) => [r.key, r.value]));
  return {
    dailyLimit: parseIntSetting(map.get("ai_chat_daily_limit_per_user"), DEFAULT_AI_CHAT_DAILY_LIMIT, 1, 1000),
    maxAnswerTokens: parseIntSetting(map.get("ai_chat_max_answer_tokens"), DEFAULT_AI_CHAT_MAX_ANSWER_TOKENS, 100, 4000),
    maxDraftTokens: parseIntSetting(map.get("ai_chat_max_draft_tokens"), DEFAULT_AI_CHAT_MAX_DRAFT_TOKENS, 200, 6000),
    memoryLimitTokens: parseIntSetting(
      map.get("ai_chat_memory_limit_tokens"),
      DEFAULT_AI_CHAT_MEMORY_LIMIT_TOKENS,
      4_000,
      MAX_AI_CHAT_MEMORY_LIMIT_TOKENS,
    ),
  };
}

export async function getTodayAiUsageCount(supabase: SupabaseClient<Database>, userId: string, now: Date = new Date()): Promise<number> {
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .not("feature", "in", "(chat_turn,chat_scope_guard,chat_compact,chat_off_topic,voice_transcribe)")
    .gte("created_at", getTunisDayStartIso(now));
  return error ? 0 : (count ?? 0);
}

export async function getVoiceDailyLimit(supabase: SupabaseClient<Database>): Promise<number> {
  const { data } = await supabase.from("app_settings").select("value").eq("key", "ai_voice_daily_limit_per_user").maybeSingle();
  return parseIntSetting(data?.value, DEFAULT_AI_VOICE_DAILY_LIMIT, 1, 1000);
}

export async function getTodayVoiceUsageCount(supabase: SupabaseClient<Database>, userId: string, now: Date = new Date()): Promise<number> {
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("feature", "voice_transcribe")
    .gte("created_at", getTunisDayStartIso(now));
  return error ? 0 : (count ?? 0);
}

export async function checkDailyVoiceQuota(supabase: SupabaseClient<Database>, userId: string, now: Date = new Date()): Promise<{ used: number; limit: number }> {
  const [limit, used] = await Promise.all([getVoiceDailyLimit(supabase), getTodayVoiceUsageCount(supabase, userId, now)]);
  if (used >= limit) throw new AiDailyLimitError(used, limit);
  return { used, limit };
}

export async function getTodayChatUsageCount(supabase: SupabaseClient<Database>, userId: string, now: Date = new Date()): Promise<number> {
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("feature", "chat_turn")
    .gte("created_at", getTunisDayStartIso(now));
  return error ? 0 : (count ?? 0);
}

export async function checkDailyAiQuota(supabase: SupabaseClient<Database>, userId: string, now: Date = new Date()): Promise<{ used: number; limit: number }> {
  const [limit, used] = await Promise.all([getAiDailyLimit(supabase), getTodayAiUsageCount(supabase, userId, now)]);
  if (used >= limit) throw new AiDailyLimitError(used, limit);
  return { used, limit };
}

export async function checkDailyChatQuota(supabase: SupabaseClient<Database>, userId: string, now: Date = new Date()): Promise<{ used: number; limit: number }> {
  const [settings, used] = await Promise.all([getAiChatSettings(supabase), getTodayChatUsageCount(supabase, userId, now)]);
  if (used >= settings.dailyLimit) throw new AiDailyLimitError(used, settings.dailyLimit);
  return { used, limit: settings.dailyLimit };
}

export async function getAiMonthlyBudgetStatus(supabase: SupabaseClient<Database>): Promise<AiMonthlyBudgetStatus> {
  const { data, error } = await supabase.rpc("get_ai_monthly_spend_summary");
  if (error || !data || typeof data !== "object") {
    return { monthStart: getTunisMonthStartIso(), budgetUsd: DEFAULT_AI_MONTHLY_BUDGET_USD, spentUsd: 0, callsCount: 0, percentUsed: 0, isWarning80: false, isChatPaused90: false, isPaused100: false };
  }
  const row = data as Record<string, unknown>;
  const budgetUsd = parseMonthlyBudgetValue(row.budget_usd);
  const spentUsd = Number(row.spent_usd ?? 0);
  const callsCount = Number(row.calls_count ?? 0);
  return {
    monthStart: typeof row.month_start === "string" ? row.month_start : getTunisMonthStartIso(),
    budgetUsd, spentUsd, callsCount,
    ...computeBudgetThresholds(spentUsd, budgetUsd),
  };
}

export async function checkMonthlyAiBudget(supabase: SupabaseClient<Database>, options?: { forChat?: boolean }): Promise<AiMonthlyBudgetStatus> {
  const status = await getAiMonthlyBudgetStatus(supabase);
  if (options?.forChat ? status.isChatPaused90 : status.isPaused100) {
    throw new AiBudgetPausedError(status.spentUsd, status.budgetUsd);
  }
  return status;
}

export async function recordAiUsage(params: {
  userId: string | null; feature: string; model: string;
  inputTokens: number; outputTokens: number; cachedTokens?: number; costUsd?: number; offTopic?: boolean;
}): Promise<string> {
  const safeIn = Math.max(0, Math.trunc(params.inputTokens));
  const safeOut = Math.max(0, Math.trunc(params.outputTokens));
  const safeCached = Math.max(0, Math.trunc(params.cachedTokens ?? 0));
  const safeCost = Math.max(0, params.costUsd ?? estimateAiCostUsd({ model: params.model, inputTokens: safeIn, cacheReadTokens: safeCached, outputTokens: safeOut }));
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("record_ai_usage", {
    p_feature: params.feature, p_model: params.model, p_input_tokens: safeIn, p_output_tokens: safeOut,
    p_cached_tokens: safeCached, p_cost_usd: safeCost, p_off_topic: Boolean(params.offTopic),
    ...(params.userId ? { p_user_id: params.userId } : {}),
  });
  if (error || !data) throw new Error(`Failed recording AI usage: ${error?.message ?? "empty id"}`);
  return data;
}
