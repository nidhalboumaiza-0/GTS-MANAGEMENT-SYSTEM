import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { AiDailyLimitError } from "./errors";

export const DEFAULT_AI_DAILY_LIMIT = 50;

export function getTunisDayStartIso(now: Date = new Date()): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return new Date(`${datePart}T00:00:00+01:00`).toISOString();
}

export function parseDailyLimitValue(raw: unknown): number {
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1) return raw;
  if (typeof raw === "string") {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isInteger(parsed) && parsed >= 1) return parsed;
  }
  return DEFAULT_AI_DAILY_LIMIT;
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

export async function recordAiUsage(params: {
  supabase?: SupabaseClient<Database>;
  userId: string | null;
  feature: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}): Promise<void> {
  const safeIn = Math.max(0, Math.trunc(params.inputTokens));
  const safeOut = Math.max(0, Math.trunc(params.outputTokens));

  if (params.userId && params.supabase) {
    const { error } = await params.supabase.rpc("record_ai_usage", {
      p_feature: params.feature,
      p_model: params.model,
      p_input_tokens: safeIn,
      p_output_tokens: safeOut,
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
  });
  if (error) throw new Error(`Failed recording system AI usage: ${error.message}`);
}
