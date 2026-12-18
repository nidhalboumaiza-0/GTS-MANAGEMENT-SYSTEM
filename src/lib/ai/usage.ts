import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { AiBudgetPausedError, AiDailyLimitError } from "./errors";
import { estimateAiCostUsd } from "./pricing";

export const DEFAULT_AI_DAILY_LIMIT = 50;
export const DEFAULT_AI_MONTHLY_BUDGET_USD = 25;

export interface AiMonthlyBudgetStatus {
  monthStart: string;
  budgetUsd: number;
  spentUsd: number;
  callsCount: number;
  percentUsed: number;
  isWarning80: boolean;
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

export function parseDailyLimitValue(raw: unknown): number {
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1) return raw;
  if (typeof raw === "string") {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isInteger(parsed) && parsed >= 1) return parsed;
  }
  return DEFAULT_AI_DAILY_LIMIT;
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
  const percentUsed = safeBudget <= 0 ? (safeSpent > 0 ? 100 : 100) : Math.round((safeSpent / safeBudget) * 1000) / 10;
  return {
    percentUsed,
    isWarning80: percentUsed >= 80,
    isPaused100: percentUsed >= 100,
  };
}

export async function getAiDailyLimit(
  supabase: SupabaseClient<Database>,
): Promise<number> {
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "ai_daily_limit_per_user")
    .maybeSingle();
  return parseDailyLimitValue(data?.value);
}

export async function getTodayAiUsageCount(
  supabase: SupabaseClient<Database>,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const dayStart = getTunisDayStartIso(now);
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", dayStart);
  if (error) return 0;
  return count ?? 0;
}

export async function checkDailyAiQuota(
  supabase: SupabaseClient<Database>,
  userId: string,
  now: Date = new Date(),
): Promise<{ used: number; limit: number }> {
  const [limit, used] = await Promise.all([
    getAiDailyLimit(supabase),
    getTodayAiUsageCount(supabase, userId, now),
  ]);
  if (used >= limit) throw new AiDailyLimitError(used, limit);
  return { used, limit };
}

export async function getAiMonthlyBudgetStatus(
  supabase: SupabaseClient<Database>,
): Promise<AiMonthlyBudgetStatus> {
  const { data, error } = await supabase.rpc("get_ai_monthly_spend_summary");
  if (error || !data || typeof data !== "object") {
    return {
      monthStart: getTunisMonthStartIso(),
      budgetUsd: DEFAULT_AI_MONTHLY_BUDGET_USD,
      spentUsd: 0,
      callsCount: 0,
      percentUsed: 0,
      isWarning80: false,
      isPaused100: false,
    };
  }
  const row = data as Record<string, unknown>;
  const budgetUsd = parseMonthlyBudgetValue(row.budget_usd);
  const spentUsd = Number(row.spent_usd ?? 0);
  const callsCount = Number(row.calls_count ?? 0);
  const thresholds = computeBudgetThresholds(spentUsd, budgetUsd);
  return {
    monthStart: typeof row.month_start === "string" ? row.month_start : getTunisMonthStartIso(),
    budgetUsd,
    spentUsd,
    callsCount,
    ...thresholds,
  };
}

export async function checkMonthlyAiBudget(
  supabase: SupabaseClient<Database>,
): Promise<AiMonthlyBudgetStatus> {
  const status = await getAiMonthlyBudgetStatus(supabase);
  if (status.isPaused100) {
    throw new AiBudgetPausedError(status.spentUsd, status.budgetUsd);
  }
  return status;
}

export async function recordAiUsage(params: {
  supabase?: SupabaseClient<Database>;
  userId: string | null;
  feature: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
  costUsd?: number;
  offTopic?: boolean;
}): Promise<void> {
  const safeIn = Math.max(0, Math.trunc(params.inputTokens));
  const safeOut = Math.max(0, Math.trunc(params.outputTokens));
  const safeCached = Math.max(0, Math.trunc(params.cachedTokens ?? 0));
  const safeCost = Math.max(
    0,
    params.costUsd ?? estimateAiCostUsd({ model: params.model, inputTokens: safeIn, cacheReadTokens: safeCached, outputTokens: safeOut }),
  );
  const offTopic = Boolean(params.offTopic);

  if (params.userId && params.supabase) {
    const { error } = await params.supabase.rpc("record_ai_usage", {
      p_feature: params.feature,
      p_model: params.model,
      p_input_tokens: safeIn,
      p_output_tokens: safeOut,
      p_cached_tokens: safeCached,
      p_cost_usd: safeCost,
      p_off_topic: offTopic,
    });
    if (error) throw new Error(`Failed recording AI usage: ${error.message}`);
    return;
  }

  const admin = createAdminClient();
  const { error } = await admin.from("ai_usage").insert({
    user_id: params.userId,
    feature: params.feature,
    model: params.model,
    input_tokens: safeIn,
    output_tokens: safeOut,
    cached_tokens: safeCached,
    cost_usd: safeCost,
    off_topic: offTopic,
  });
  if (error) throw new Error(`Failed recording system AI usage: ${error.message}`);
  await admin.rpc("_check_and_log_ai_budget_thresholds", { p_actor_id: params.userId as string });
}
