import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  computeBudgetThresholds,
  estimateAiCostUsd,
  resolveModelPricing,
} from "@/lib/ai";

describe("Module 13B: Claude model pricing and budget thresholds", () => {
  it("resolves official pricing tiers for Claude 5.5/4.5 models and computes cache-aware costs", () => {
    const haiku = resolveModelPricing("claude-haiku-5-5");
    expect(haiku.inputPerMTok).toBe(0.1);
    expect(haiku.longPromptThreshold).toBe(100_000);
    expect(haiku.longPromptRates?.inputPerMTok).toBe(0.5);

    const shortHaikuCost = estimateAiCostUsd({
      model: "claude-haiku-5-5",
      noCacheInputTokens: 50_000,
      cacheReadTokens: 20_000,
      outputTokens: 10_000,
    });
    // 0.05*0.10 + 0.02*0.01 + 0.01*0.50 = 0.005 + 0.0002 + 0.005 = 0.0102
    expect(shortHaikuCost).toBeCloseTo(0.0102, 6);

    const longHaikuCost = estimateAiCostUsd({
      model: "claude-haiku-5-5",
      noCacheInputTokens: 1_000_000,
      cacheWriteTokens: 0,
      cacheReadTokens: 1_000_000,
      outputTokens: 1_000_000,
    });
    // 1.0*0.50 + 1.0*0.05 + 1.0*2.50 = $3.05 (>100K long prompt rate applies)
    expect(longHaikuCost).toBeCloseTo(3.05, 6);

    const sonnetCost = estimateAiCostUsd({
      model: "claude-sonnet-5-5",
      noCacheInputTokens: 500_000,
      cacheWriteTokens: 200_000,
      cacheReadTokens: 1_000_000,
      outputTokens: 100_000,
    });
    // 0.5*2.0 + 0.2*2.5 + 1.0*0.10 + 0.1*10.0 = $2.60
    expect(sonnetCost).toBeCloseTo(2.6, 6);

    expect(estimateAiCostUsd({ model: "whisper-large-v3-turbo", inputTokens: 1000, outputTokens: 500 })).toBe(0);
  });

  it("computes 80% warning and 100% pause budget thresholds accurately", () => {
    expect(computeBudgetThresholds(15, 25)).toMatchObject({
      percentUsed: 60,
      isWarning80: false,
      isPaused100: false,
    });
    expect(computeBudgetThresholds(20, 25)).toMatchObject({
      percentUsed: 80,
      isWarning80: true,
      isPaused100: false,
    });
    expect(computeBudgetThresholds(25, 25)).toMatchObject({
      percentUsed: 100,
      isWarning80: true,
      isPaused100: true,
    });
    expect(computeBudgetThresholds(0, 0)).toMatchObject({
      percentUsed: 100,
      isWarning80: true,
      isPaused100: true,
    });
  });
});
