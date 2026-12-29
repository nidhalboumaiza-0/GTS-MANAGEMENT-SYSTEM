import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import {
  AiBudgetPausedError,
  checkMonthlyAiBudget,
  createFakeLanguageModel,
  generateAiText,
  getAiMonthlyBudgetStatus,
  getTunisMonthStartIso,
} from "@/lib/ai";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
let originalBudget: Database["public"]["Tables"]["app_settings"]["Row"]["value"] = 25;
const createdUsageIds: string[] = [];

describe("Module 13B: monthly AI budget 80% warning & 100% pause", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod13b");
    const { data } = await ctx.adminService
      .from("app_settings")
      .select("value")
      .eq("key", "ai_monthly_budget_usd")
      .maybeSingle();
    if (data) originalBudget = data.value;
  }, 60_000);

  afterAll(async () => {
    const { error: setErr } = await ctx.adminService
      .from("app_settings")
      .upsert({ key: "ai_monthly_budget_usd", value: originalBudget });
    if (setErr) throw new Error(`app_settings restore failed: ${setErr.message}`);
    if (createdUsageIds.length > 0) {
      const { error: uErr } = await ctx.adminService.from("ai_usage").delete().in("id", createdUsageIds);
      if (uErr) throw new Error(`ai_usage teardown failed: ${uErr.message}`);
    }
    await teardownRlsContext(ctx);
  }, 30_000);

  it("logs 80% warning and pauses AI execution at 100% budget", async () => {
    await ctx.adminUser.client.from("app_settings").upsert({ key: "ai_monthly_budget_usd", value: 10 });

    const { data: warnId, error: warnErr } = await ctx.adminService.rpc("record_ai_usage", {
      p_feature: "summary",
      p_model: "claude-sonnet-5-5",
      p_input_tokens: 1000,
      p_output_tokens: 500,
      p_cached_tokens: 0,
      p_cost_usd: 8.2,
      p_off_topic: false,
      p_user_id: ctx.emp1.id,
    });
    expect(warnErr).toBeNull();
    if (warnId) createdUsageIds.push(warnId);

    const warnStatus = await getAiMonthlyBudgetStatus(ctx.emp1.client);
    expect(warnStatus.isWarning80).toBe(true);
    expect(warnStatus.isPaused100).toBe(false);

    const { data: pauseId, error: pauseErr } = await ctx.adminService.rpc("record_ai_usage", {
      p_feature: "summary",
      p_model: "claude-sonnet-5-5",
      p_input_tokens: 1000,
      p_output_tokens: 500,
      p_cached_tokens: 0,
      p_cost_usd: 2.1,
      p_off_topic: false,
      p_user_id: ctx.emp1.id,
    });
    expect(pauseErr).toBeNull();
    if (pauseId) createdUsageIds.push(pauseId);

    await expect(checkMonthlyAiBudget(ctx.emp1.client)).rejects.toBeInstanceOf(AiBudgetPausedError);

    const pausedFake = createFakeLanguageModel({
      modelId: "claude-haiku-5-5",
      responses: [{ type: "text", text: "should never run" }],
    });
    await expect(
      generateAiText({
        feature: "chat",
        prompt: "Blocked by budget",
        supabase: ctx.emp1.client,
        userId: ctx.emp1.id,
        skipQuotaCheck: true,
        modelOverride: pausedFake,
      }),
    ).rejects.toBeInstanceOf(AiBudgetPausedError);
    expect(pausedFake.doGenerateCalls).toHaveLength(0);

    const { data: thresholdLogs } = await ctx.adminService
      .from("activity_log")
      .select("action")
      .in("action", ["ai_budget_warning_80", "ai_budget_paused_100"])
      .gte("created_at", getTunisMonthStartIso());
    const actions = new Set((thresholdLogs ?? []).map((r) => r.action));
    expect(actions.has("ai_budget_warning_80")).toBe(true);
    expect(actions.has("ai_budget_paused_100")).toBe(true);
  });
});
