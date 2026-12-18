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
    await ctx.adminService
      .from("app_settings")
      .upsert({ key: "ai_daily_limit_per_user", value: originalLimit });
    if (createdUsageIds.length > 0) {
      await ctx.adminService.from("ai_usage").delete().in("id", createdUsageIds);
    }
    await ctx.adminService
      .from("ai_usage")
      .delete()
      .in("user_id", [ctx.emp1.id, ctx.emp2.id, ctx.adminUser.id]);
    await teardownRlsContext(ctx);
  }, 30_000);

  it("blocks direct mutations on ai_usage for all roles and scopes SELECT to admin or owner", async () => {
    const anon = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const adminInsert = await ctx.adminUser.client.from("ai_usage").insert({
      user_id: ctx.adminUser.id,
      feature: "test",
      model: "fake",
      input_tokens: 1,
      output_tokens: 1,
    });
    expect(adminInsert.error).not.toBeNull();

    const empInsert = await ctx.emp1.client.from("ai_usage").insert({
      user_id: ctx.emp1.id,
      feature: "test",
      model: "fake",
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
        model: "openai/gpt-oss-20b",
        input_tokens: 10,
        output_tokens: 5,
      })
      .select("id")
      .single();
    if (sysRow?.id) createdUsageIds.push(sysRow.id);

    const { data: u1Id, error: rpc1Err } = await ctx.emp1.client.rpc("record_ai_usage", {
      p_feature: "chat",
      p_model: "openai/gpt-oss-120b",
      p_input_tokens: 15,
      p_output_tokens: 9,
    });
    expect(rpc1Err).toBeNull();
    if (u1Id) createdUsageIds.push(u1Id);

    const { data: u2Id } = await ctx.emp2.client.rpc("record_ai_usage", {
      p_feature: "chat",
      p_model: "openai/gpt-oss-120b",
      p_input_tokens: 8,
      p_output_tokens: 4,
    });
    if (u2Id) createdUsageIds.push(u2Id);

    const disabledRpc = await ctx.disabledEmp.client.rpc("record_ai_usage", {
      p_feature: "chat",
      p_model: "fake",
      p_input_tokens: 1,
      p_output_tokens: 1,
    });
    expect(disabledRpc.error).not.toBeNull();

    const emp1Read = await ctx.emp1.client
      .from("ai_usage")
      .select("id, user_id")
      .in("id", createdUsageIds);
    expect(emp1Read.data?.map((r) => r.id)).toEqual([u1Id]);

    const adminRead = await ctx.adminUser.client
      .from("ai_usage")
      .select("id")
      .in("id", createdUsageIds);
    expect(adminRead.data?.length).toBe(3);

    const disabledRead = await ctx.disabledEmp.client.from("ai_usage").select("id");
    expect(disabledRead.data ?? []).toEqual([]);

    const adminDelete = await ctx.adminUser.client.from("ai_usage").delete().eq("id", u1Id!);
    expect(adminDelete.error || (adminDelete.count ?? 0) === 0).toBeTruthy();
  });

  it("reads daily limit from app_settings and blocks requests once the user limit is reached", async () => {
    const empUpdate = await ctx.emp1.client
      .from("app_settings")
      .upsert({ key: "ai_daily_limit_per_user", value: 999 });
    expect(empUpdate.error).not.toBeNull();

    const adminUpdate = await ctx.adminUser.client
      .from("app_settings")
      .upsert({ key: "ai_daily_limit_per_user", value: 2 });
    expect(adminUpdate.error).toBeNull();

    expect(await getAiDailyLimit(ctx.emp2.client)).toBe(2);

    const fake = createFakeLanguageModel({
      responses: [{ type: "text", text: "ok" }, { type: "text", text: "blocked" }],
    });
    const res = await generateAiText({
      feature: "chat",
      prompt: "Check second allowed call for emp2",
      supabase: ctx.emp2.client,
      userId: ctx.emp2.id,
      modelOverride: fake,
    });
    expect(res.text).toBe("ok");

    await expect(checkDailyAiQuota(ctx.emp2.client, ctx.emp2.id)).rejects.toBeInstanceOf(
      AiDailyLimitError,
    );
    await expect(
      generateAiText({
        feature: "chat",
        prompt: "Third call exceeds limit",
        supabase: ctx.emp2.client,
        userId: ctx.emp2.id,
        modelOverride: fake,
      }),
    ).rejects.toBeInstanceOf(AiDailyLimitError);
    expect(fake.doGenerateCalls).toHaveLength(1);
  });
});
