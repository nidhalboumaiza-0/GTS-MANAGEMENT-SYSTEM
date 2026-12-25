import "server-only";
import type { LanguageModelUsage } from "ai";

export interface ModelPriceRates {
  inputPerMTok: number;
  outputPerMTok: number;
  cacheWritePerMTok: number;
  cacheReadPerMTok: number;
  longPromptThreshold?: number;
  longPromptRates?: Omit<ModelPriceRates, "longPromptThreshold" | "longPromptRates">;
}

/**
 * Estimated USD pricing per million tokens (MTok).
 * Checked against official Claude pricing on 2026-12-18 (see README.md).
 */
export const MODEL_PRICE_TABLE: Record<string, ModelPriceRates> = {
  "claude-haiku-5-5": {
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
    cacheWritePerMTok: 0.125,
    cacheReadPerMTok: 0.01,
    longPromptThreshold: 100_000,
    longPromptRates: {
      inputPerMTok: 0.5,
      outputPerMTok: 2.5,
      cacheWritePerMTok: 0.625,
      cacheReadPerMTok: 0.05,
    },
  },
  "claude-sonnet-5-5": {
    inputPerMTok: 2.0,
    outputPerMTok: 10.0,
    cacheWritePerMTok: 2.5,
    cacheReadPerMTok: 0.1,
  },
  "claude-opus-5-5": {
    inputPerMTok: 4.0,
    outputPerMTok: 20.0,
    cacheWritePerMTok: 5.0,
    cacheReadPerMTok: 0.2,
  },
  "claude-haiku-4-5": {
    inputPerMTok: 1.0,
    outputPerMTok: 5.0,
    cacheWritePerMTok: 1.25,
    cacheReadPerMTok: 0.1,
  },
  "claude-sonnet-4-5": {
    inputPerMTok: 3.0,
    outputPerMTok: 15.0,
    cacheWritePerMTok: 3.75,
    cacheReadPerMTok: 0.3,
  },
};

const ZERO_RATES: ModelPriceRates = {
  inputPerMTok: 0,
  outputPerMTok: 0,
  cacheWritePerMTok: 0,
  cacheReadPerMTok: 0,
};

export function resolveModelPricing(modelId: string): ModelPriceRates {
  const lower = modelId.trim().toLowerCase().replace(/^fake\//, "");
  if (lower.includes("whisper")) return ZERO_RATES;
  for (const [key, rates] of Object.entries(MODEL_PRICE_TABLE)) {
    if (lower === key || lower.startsWith(`${key}-`)) return rates;
  }
  if (lower.includes("haiku")) return MODEL_PRICE_TABLE["claude-haiku-5-5"];
  if (lower.includes("sonnet")) return MODEL_PRICE_TABLE["claude-sonnet-5-5"];
  if (lower.includes("opus")) return MODEL_PRICE_TABLE["claude-opus-5-5"];
  return MODEL_PRICE_TABLE["claude-haiku-5-5"];
}

export interface TokenUsageBreakdown {
  inputTokens: number;
  noCacheInputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
}

function nonNeg(v: number | null | undefined): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

export function extractTokenUsageBreakdown(
  usage?: LanguageModelUsage | null,
): TokenUsageBreakdown {
  const details = usage?.inputTokenDetails;
  const totalInput = nonNeg(usage?.inputTokens);
  const cacheReadTokens = nonNeg(details?.cacheReadTokens);
  const cacheWriteTokens = nonNeg(details?.cacheWriteTokens);
  const fallbackNoCache = Math.max(0, totalInput - cacheReadTokens - cacheWriteTokens);
  const noCacheInputTokens = nonNeg(details?.noCacheTokens ?? fallbackNoCache);

  return {
    inputTokens: totalInput,
    noCacheInputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    outputTokens: nonNeg(usage?.outputTokens),
  };
}

export function estimateAiCostUsd(params: {
  model: string;
  inputTokens?: number;
  noCacheInputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  outputTokens?: number;
}): number {
  const baseRates = resolveModelPricing(params.model);
  const cacheRead = Math.max(0, params.cacheReadTokens ?? 0);
  const cacheWrite = Math.max(0, params.cacheWriteTokens ?? 0);
  const totalIn = Math.max(0, params.inputTokens ?? (params.noCacheInputTokens ?? 0) + cacheRead + cacheWrite);
  const noCacheIn = Math.max(0, params.noCacheInputTokens ?? Math.max(0, totalIn - cacheRead - cacheWrite));
  const out = Math.max(0, params.outputTokens ?? 0);

  const rates =
    baseRates.longPromptThreshold && totalIn > baseRates.longPromptThreshold && baseRates.longPromptRates
      ? baseRates.longPromptRates
      : baseRates;

  const usd =
    (noCacheIn * rates.inputPerMTok +
      cacheWrite * rates.cacheWritePerMTok +
      cacheRead * rates.cacheReadPerMTok +
      out * rates.outputPerMTok) /
    1_000_000;

  return Number(usd.toFixed(6));
}

/**
 * D7: Groq Whisper pricing checked 2026-12-25:
 * - whisper-large-v3-turbo: $0.04 / hour (10s minimum)
 * - whisper-large-v3:       $0.111 / hour (10s minimum)
 */
export function estimateSttCostUsd(params: { model: string; durationSeconds?: number | null }): {
  billedSeconds: number;
  costUsd: number;
} {
  const lower = params.model.trim().toLowerCase().replace(/^fake\//, "");
  const rawSec = typeof params.durationSeconds === "number" && Number.isFinite(params.durationSeconds) && params.durationSeconds > 0
    ? params.durationSeconds
    : 10;
  const billedSeconds = Math.max(10, Math.ceil(rawSec));
  const perHour = lower.includes("turbo") ? 0.04 : lower.includes("whisper") ? 0.111 : 0.04;
  return { billedSeconds, costUsd: Number(((billedSeconds / 3600) * perHour).toFixed(6)) };
}
