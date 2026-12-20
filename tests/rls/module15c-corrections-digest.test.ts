import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
const createdEmailIds: string[] = [];

describe("Module 15C: live RLS on email_ai_corrections & digest scoping", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod15c");
  }, 60_000);

  afterAll(async () => {
    if (createdEmailIds.length > 0) await ctx.adminService.from("emails").delete().in("id", createdEmailIds);
    await teardownRlsContext(ctx);
  }, 30_000);

  it("scopes email_ai_corrections to owner + admin and blocks client inserts", async () => {
    const { data: stu } = await ctx.adminService.from("students").insert({
      first_name: "Ines",
      last_name: `Mod15c_${Date.now()}`,
      country_id: ctx.franceId,
      level_id: ctx.masterId,
      created_by: ctx.emp1.id,
      assigned_to: ctx.emp1.id,
    }).select("id").single();
    ctx.createdStudentIds.push(stu!.id);

    const { data: email } = await ctx.adminService.from("emails").insert({
      message_id: `<mod15c-${Date.now()}@example.com>`,
      student_id: stu!.id,
      sender: "info@univ-15c.fr",
      subject: "Mod15C test",
      body_text: "Hello",
      received_at: new Date().toISOString(),
      ai_status: "done",
      review_status: "to_check",
    }).select("id").single();
    createdEmailIds.push(email!.id);

    const { data: corr } = await ctx.adminService.from("email_ai_corrections").insert({
      email_id: email!.id,
      student_id: stu!.id,
      original_type: "other",
      corrected_type: null,
      action: "dismissed",
      reason: "Doublon",
      summary_snapshot: "Message de test",
      corrected_by: ctx.emp1.id,
    }).select("id").single();

    const [{ data: emp1Rows }, { data: emp2Rows }, { data: adminRows }] = await Promise.all([
      ctx.emp1.client.from("email_ai_corrections").select("id").eq("id", corr!.id),
      ctx.emp2.client.from("email_ai_corrections").select("id").eq("id", corr!.id),
      ctx.adminUser.client.from("email_ai_corrections").select("id").eq("id", corr!.id),
    ]);
    expect(emp1Rows).toHaveLength(1);
    expect(emp2Rows).toHaveLength(0);
    expect(adminRows).toHaveLength(1);

    const { error: clientInsertErr } = await ctx.emp1.client.from("email_ai_corrections").insert({
      email_id: email!.id,
      student_id: stu!.id,
      action: "dismissed",
    });
    expect(clientInsertErr).not.toBeNull();
  }, 45_000);
});
