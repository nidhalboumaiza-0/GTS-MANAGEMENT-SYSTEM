import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import {
  AiDailyLimitError,
  checkDailyAiQuota,
  createFakeLanguageModel,
  generateAiText,
  getAiDailyLimit,
  getTunisMonthStartIso,
} from "@/lib/ai";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
let originalLimit: Database["public"]["Tables"]["app_settings"]["Row"]["value"] = 50;
const createdUsageIds: string[] = [];

describe("Module 13: ai_usage RLS and daily limits", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod13");
    const { data: origRow } = await ctx.adminService
      .from("app_settings")
      .select("value")
      .eq("key", "ai_daily_limit_per_user")
      .maybeSingle();
    if (origRow) originalLimit = origRow.value;
  }, 60_000);

  afterAll(async () => {
    await ctx.adminService.from("app_settings").upsert({ key: "ai_daily_limit_per_user", value: originalLimit });
    if (createdUsageIds.length > 0) {
      await ctx.adminService.from("ai_usage").delete().in("id", createdUsageIds);
    }
    await ctx.adminService.from("ai_usage").delete().in("user_id", [ctx.emp1.id, ctx.emp2.id, ctx.adminUser.id]);
    await teardownRlsContext(ctx);
  }, 30_000);

  it("blocks direct mutations on ai_usage for all roles and scopes SELECT + admin summary RPC", async () => {
    const anon = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const adminInsert = await ctx.adminUser.client.from("ai_usage").insert({
      user_id: ctx.adminUser.id,
      feature: "test",
      model: "claude-haiku-5-5",
      input_tokens: 1,
      output_tokens: 1,
    });
    expect(adminInsert.error).not.toBeNull();

    const empInsert = await ctx.emp1.client.from("ai_usage").insert({
      user_id: ctx.emp1.id,
      feature: "test",
      model: "claude-haiku-5-5",
      input_tokens: 1,
      output_tokens: 1,
    });
    expect(empInsert.error).not.toBeNull();

    const anonRead = await anon.from("ai_usage").select("id");
    expect(anonRead.data ?? []).toEqual([]);

    const { data: sysRow } = await ctx.adminService
      .from("ai_usage")
      .insert({
        user_id: null,
        feature: "digest",
        model: "claude-haiku-5-5",
        input_tokens: 100,
        output_tokens: 50,
        cached_tokens: 20,
        cost_usd: 0.0001,
        off_topic: false,
      })
      .select("id")
      .single();
    if (sysRow?.id) createdUsageIds.push(sysRow.id);

    const empRpc = await ctx.emp1.client.rpc("record_ai_usage", {
      p_feature: "chat",
      p_model: "claude-sonnet-5-5",
      p_input_tokens: 150,
      p_output_tokens: 90,
      p_cost_usd: 9999,
      p_user_id: ctx.emp1.id,
    });
    expect(empRpc.error).not.toBeNull();

    const adminClientRpc = await ctx.adminUser.client.rpc("record_ai_usage", {
      p_feature: "chat",
      p_model: "claude-sonnet-5-5",
      p_input_tokens: 150,
      p_output_tokens: 90,
      p_user_id: ctx.adminUser.id,
    });
    expect(adminClientRpc.error).not.toBeNull();

    const disabledRpc = await ctx.disabledEmp.client.rpc("record_ai_usage", {
      p_feature: "chat",
      p_model: "claude-haiku-5-5",
      p_input_tokens: 1,
      p_output_tokens: 1,
    });
    expect(disabledRpc.error).not.toBeNull();

    const { data: u1Id, error: srv1Err } = await ctx.adminService.rpc("record_ai_usage", {
      p_feature: "chat",
      p_model: "claude-sonnet-5-5",
      p_input_tokens: 150,
      p_output_tokens: 90,
      p_cached_tokens: 50,
      p_cost_usd: 0.0012,
      p_off_topic: true,
      p_user_id: ctx.emp1.id,
    });
    expect(srv1Err).toBeNull();
    if (u1Id) createdUsageIds.push(u1Id);

    const { data: u2Id, error: srv2Err } = await ctx.adminService.rpc("record_ai_usage", {
      p_feature: "chat",
      p_model: "claude-haiku-5-5",
      p_input_tokens: 80,
      p_output_tokens: 40,
      p_cached_tokens: 10,
      p_cost_usd: 0.0003,
      p_off_topic: false,
      p_user_id: ctx.emp2.id,
    });
    expect(srv2Err).toBeNull();
    if (u2Id) createdUsageIds.push(u2Id);

    const emp1Read = await ctx.emp1.client.from("ai_usage").select("id, cached_tokens, off_topic").in("id", createdUsageIds);
    expect(emp1Read.data?.map((r) => r.id)).toEqual([u1Id]);
    expect(emp1Read.data?.[0]).toMatchObject({ cached_tokens: 50, off_topic: true });

    const adminRead = await ctx.adminUser.client.from("ai_usage").select("id").in("id", createdUsageIds);
    expect(adminRead.data?.length).toBe(3);

    const disabledRead = await ctx.disabledEmp.client.from("ai_usage").select("id");
    expect(disabledRead.data ?? []).toEqual([]);

    const month = getTunisMonthStartIso().slice(0, 7);
    expect((await ctx.emp1.client.rpc("get_admin_ai_usage_summary", { p_month: month })).error).not.toBeNull();
    expect((await ctx.adminUser.client.rpc("get_admin_ai_usage_summary", { p_month: month })).error).toBeNull();

    const adminDelete = await ctx.adminUser.client.from("ai_usage").delete().eq("id", u1Id!);
    expect(adminDelete.error || (adminDelete.count ?? 0) === 0).toBeTruthy();
  });

  it("enforces daily per-user quota from app_settings", async () => {
    const empUpdate = await ctx.emp1.client.from("app_settings").upsert({ key: "ai_daily_limit_per_user", value: 999 });
    expect(empUpdate.error).not.toBeNull();

    await ctx.adminUser.client.from("app_settings").upsert({ key: "ai_daily_limit_per_user", value: 2 });
    expect(await getAiDailyLimit(ctx.emp2.client)).toBe(2);

    const fake = createFakeLanguageModel({
      modelId: "claude-haiku-5-5",
      responses: [
        { type: "text", text: "ok", inputTokens: 1000, outputTokens: 500 },
        { type: "text", text: "blocked" },
      ],
    });
    const res = await generateAiText({
      feature: "chat",
      prompt: "Check allowed call",
      supabase: ctx.emp2.client,
      userId: ctx.emp2.id,
      skipBudgetCheck: true,
      modelOverride: fake,
    });
    expect(res.text).toBe("ok");
    expect(res.costUsd).toBeGreaterThan(0);

    const { data: emp2Rows } = await ctx.emp2.client
      .from("ai_usage")
      .select("cost_usd, input_tokens, output_tokens")
      .eq("user_id", ctx.emp2.id);
    expect(emp2Rows?.length).toBe(2);
    expect(emp2Rows?.some((r) => Number(r.cost_usd) > 0 && r.input_tokens === 1000)).toBe(true);

    await expect(checkDailyAiQuota(ctx.emp2.client, ctx.emp2.id)).rejects.toBeInstanceOf(AiDailyLimitError);
    await expect(
      generateAiText({
        feature: "chat",
        prompt: "Third call exceeds limit",
        supabase: ctx.emp2.client,
        userId: ctx.emp2.id,
        skipBudgetCheck: true,
        modelOverride: fake,
      }),
    ).rejects.toBeInstanceOf(AiDailyLimitError);
    expect(fake.doGenerateCalls).toHaveLength(1);
  });
});
