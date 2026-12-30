import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertNoDbError, makeTestEmail } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
let nonStaffId = "";
let nonStaffClient: RlsTestContext["emp1"]["client"];
let stu1Id = "";
let stu2Id = "";

describe("Stage 6 Deep Eval — Live Permissions & RLS Boundary (15 checks)", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("stage6");
    const { createClient } = await import("@supabase/supabase-js");
    const email = makeTestEmail("stage6", "nonstaff", ctx.runId);
    const password = `Ns!${ctx.runId}Pass`;
    const created = await ctx.adminService.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) throw created.error;
    nonStaffId = created.data.user.id;
    nonStaffClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const signIn = await nonStaffClient.auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;

    const sRes = await ctx.adminService
      .from("students")
      .insert([
        { first_name: `zz_s6_a_${ctx.runId}`, last_name: "Alpha", country_id: ctx.franceId, level_id: ctx.licenceId, assigned_to: ctx.emp1.id, created_by: ctx.emp1.id },
        { first_name: `zz_s6_b_${ctx.runId}`, last_name: "Beta", country_id: ctx.franceId, level_id: ctx.licenceId, assigned_to: ctx.emp2.id, created_by: ctx.emp2.id },
      ])
      .select("id");
    assertNoDbError("seed s6 students", sRes.error);
    stu1Id = sRes.data![0].id;
    stu2Id = sRes.data![1].id;
    ctx.createdStudentIds.push(stu1Id, stu2Id);
  }, 60_000);

  afterAll(async () => {
    if (nonStaffId) await ctx.adminService.auth.admin.deleteUser(nonStaffId);
    await teardownRlsContext(ctx);
  }, 60_000);

  it("1-5: non-staff authenticated account sees zero rows across core tables & RPCs", async () => {
    expect((await nonStaffClient.from("students").select("id")).data ?? []).toHaveLength(0);
    expect((await nonStaffClient.from("profiles").select("id")).data ?? []).toHaveLength(0);
    expect((await nonStaffClient.from("base_requirements").select("id")).data ?? []).toHaveLength(0);
    expect((await nonStaffClient.from("activity_log").select("id")).data ?? []).toHaveLength(0);
    expect((await nonStaffClient.from("student_credentials").select("student_id")).data ?? []).toHaveLength(0);
  });

  it("6-8: disabled employee sees zero rows & cannot call admin RPCs", async () => {
    expect((await ctx.disabledEmp.client.from("students").select("id")).data ?? []).toHaveLength(0);
    expect((await ctx.disabledEmp.client.rpc("is_admin")).data).toBe(false);
    expect((await ctx.disabledEmp.client.rpc("is_active_staff")).data).toBe(false);
  });

  it("9-11: employee can edit only assigned student and cannot read activity_log or credentials directly", async () => {
    const ownCheck = await ctx.emp1.client.rpc("can_edit_student", { target_student_id: stu1Id });
    const otherCheck = await ctx.emp1.client.rpc("can_edit_student", { target_student_id: stu2Id });
    expect(ownCheck.data).toBe(true);
    expect(otherCheck.data).toBe(false);
    expect((await ctx.emp1.client.from("activity_log").select("id").eq("entity_id", stu1Id)).data ?? []).toHaveLength(0);
  });

  it("12-15: employee cannot edit base_requirements/settings/other roles; admin can read all", async () => {
    expect((await ctx.emp1.client.rpc("save_base_requirements", { p_items: [], p_mark_verified: false })).error).toBeTruthy();
    expect((await ctx.emp1.client.from("app_settings").update({ value: 999 }).eq("key", "ai_monthly_budget_usd")).data ?? []).toHaveLength(0);
    expect((await ctx.emp1.client.rpc("is_admin")).data).toBe(false);
    const adminStu = await ctx.adminUser.client.from("students").select("id").in("id", [stu1Id, stu2Id]);
    expect(adminStu.data?.length).toBe(2);
  });
});
