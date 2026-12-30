import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertNoDbError } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Stage 5: database role guards, self-protection, and role-change audit", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("stage5");
  }, 60_000);

  afterAll(async () => {
    await ctx.adminService.from("activity_log").delete().eq("entity", "profiles").in("entity_id", [ctx.adminUser.id, ctx.emp1.id, ctx.emp2.id]);
    await ctx.adminService.from("notifications").delete().in("user_id", [ctx.adminUser.id, ctx.emp1.id, ctx.emp2.id]);
    await teardownRlsContext(ctx);
  }, 60_000);

  it("refuses self-demotion, self-disable, and non-admin role changes in the database", async () => {
    const selfDemote = await ctx.adminUser.client.from("profiles").update({ role: "employee" }).eq("id", ctx.adminUser.id);
    expect(selfDemote.error?.message ?? "").toMatch(/Cannot change your own role/i);

    const selfDisable = await ctx.adminUser.client.from("profiles").update({ is_active: false }).eq("id", ctx.adminUser.id);
    expect(selfDisable.error?.message ?? "").toMatch(/Cannot disable or enable your own account/i);

    const empPromoteSelf = await ctx.emp1.client.from("profiles").update({ role: "admin" }).eq("id", ctx.emp1.id);
    expect(empPromoteSelf.error).toBeTruthy();

    const empPromoteOther = await ctx.emp1.client.from("profiles").update({ role: "admin" }).eq("id", ctx.emp2.id);
    expect(empPromoteOther.error?.message ?? "").toBe("");
    const checkEmp2 = await ctx.adminService.from("profiles").select("role").eq("id", ctx.emp2.id).single();
    expect(checkEmp2.data?.role).toBe("employee");
  });

  it("promotes and demotes an employee, audits old/new role, and removes admin rights immediately", async () => {
    const promote = await ctx.adminUser.client.from("profiles").update({ role: "admin" }).eq("id", ctx.emp1.id);
    assertNoDbError("promote emp1", promote.error);

    const asAdmin = await ctx.emp1.client.rpc("is_admin");
    expect(asAdmin.data).toBe(true);

    const demote = await ctx.adminUser.client.from("profiles").update({ role: "employee" }).eq("id", ctx.emp1.id);
    assertNoDbError("demote emp1", demote.error);

    const afterDemote = await ctx.emp1.client.rpc("is_admin");
    expect(afterDemote.data).toBe(false);

    const logs = await ctx.adminService
      .from("activity_log")
      .select("action, details, actor_id")
      .eq("entity", "profiles")
      .eq("entity_id", ctx.emp1.id)
      .eq("action", "staff_role_changed")
      .order("created_at", { ascending: true });
    assertNoDbError("select role logs", logs.error);
    expect(logs.data?.length).toBeGreaterThanOrEqual(2);
    expect(logs.data?.[0]?.details).toMatchObject({ old_role: "employee", new_role: "admin" });
    expect(logs.data?.[1]?.details).toMatchObject({ old_role: "admin", new_role: "employee" });
  });

  it("accepts 'role_changed' notifications on the notifications table", async () => {
    const ins = await ctx.adminService
      .from("notifications")
      .insert({
        user_id: ctx.emp1.id,
        type: "role_changed",
        title: "Test role changed",
        body: "Promoted then demoted",
        link: "/dashboard",
        is_important: true,
      })
      .select("id")
      .single();
    assertNoDbError("insert role_changed notification", ins.error);
    expect(ins.data?.id).toBeTruthy();
  });
});
