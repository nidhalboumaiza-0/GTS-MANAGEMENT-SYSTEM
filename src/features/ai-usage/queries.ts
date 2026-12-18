import "server-only";
import type { AppLocale } from "@/i18n/routing";
import {
  computeBudgetThresholds,
  getAiMonthlyBudgetStatus,
  getAiStatus,
  type AiMonthlyBudgetStatus,
} from "@/lib/ai";
import { getStaffSession, requireAdmin } from "@/lib/auth";
import type { AdminAiUsageData } from "./types";

function n(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : Number(v ?? 0) || 0;
}

function mapUsageTotals(raw: Record<string, unknown> | undefined) {
  return {
    costUsd: n(raw?.cost_usd),
    callsCount: n(raw?.calls_count),
    inputTokens: n(raw?.input_tokens),
    outputTokens: n(raw?.output_tokens),
    cachedTokens: n(raw?.cached_tokens),
    offTopicCount: n(raw?.off_topic_count),
  };
}

function mapArrayRows<T>(raw: unknown, mapRow: (r: Record<string, unknown>) => T): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => mapRow((item ?? {}) as Record<string, unknown>));
}

function mapPeriodEntry(r: Record<string, unknown>) {
  return {
    callsCount: n(r.calls_count),
    costUsd: n(r.cost_usd),
    inputTokens: n(r.input_tokens),
    outputTokens: n(r.output_tokens),
    cachedTokens: n(r.cached_tokens),
  };
}

function mapRawToAdminData(
  raw: Record<string, unknown>,
  status: ReturnType<typeof getAiStatus>,
): AdminAiUsageData {
  const totals = mapUsageTotals(raw.totals as Record<string, unknown> | undefined);
  const budgetUsd = n(raw.budget_usd) || 25;
  return {
    month: typeof raw.month === "string" ? raw.month : new Date().toISOString().slice(0, 7),
    budgetUsd,
    ...computeBudgetThresholds(totals.costUsd, budgetUsd),
    configured: status.configured,
    sttConfigured: status.sttConfigured,
    models: status.models,
    totals,
    byDay: mapArrayRows(raw.by_day, (r) => ({ day: String(r.day ?? ""), ...mapPeriodEntry(r) })),
    byFeature: mapArrayRows(raw.by_feature, (r) => ({ feature: String(r.feature ?? ""), ...mapPeriodEntry(r) })),
    byModel: mapArrayRows(raw.by_model, (r) => ({ model: String(r.model ?? ""), ...mapPeriodEntry(r) })),
    byUser: mapArrayRows(raw.by_user, (r) => ({
      userId: typeof r.user_id === "string" ? r.user_id : null,
      fullName: typeof r.full_name === "string" ? r.full_name : null,
      role: typeof r.role === "string" ? r.role : null,
      offTopicCount: n(r.off_topic_count),
      ...mapPeriodEntry(r),
    })),
  };
}

export async function getAdminAiUsageData(
  locale: AppLocale,
  month?: string,
): Promise<AdminAiUsageData> {
  const session = await requireAdmin({ locale });
  const cleanMonth = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : undefined;
  const { data, error } = await session.supabase.rpc(
    "get_admin_ai_usage_summary",
    cleanMonth ? { p_month: cleanMonth } : {},
  );
  if (error || !data || typeof data !== "object") {
    throw new Error(`Failed loading AI usage summary: ${error?.message ?? "invalid response"}`);
  }
  return mapRawToAdminData(data as Record<string, unknown>, getAiStatus());
}

export async function getStaffBannerBudgetStatus(): Promise<AiMonthlyBudgetStatus | null> {
  const session = await getStaffSession();
  if (!session) return null;
  const status = await getAiMonthlyBudgetStatus(session.supabase);
  if (status.isPaused100) return status;
  if (session.profile.role === "admin" && status.isWarning80) return status;
  return null;
}
