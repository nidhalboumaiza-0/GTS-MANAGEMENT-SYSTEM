import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type RlsTestContext, setupRlsContext, teardownRlsContext } from "./rls-test-helpers";

describe("Module 10C: per-user profiles.theme RLS & constraints", () => {
  let ctx: RlsTestContext;

  beforeAll(async () => {
    ctx = await setupRlsContext("theme");
  });

  afterAll(async () => {
    await teardownRlsContext(ctx);
  });

  it("allows active staff to persist own theme, rejects invalid values, and blocks disabled/other users", async () => {
    const { data: updateOwn, error: ownErr } = await ctx.emp1.client
      .from("profiles")
      .update({ theme: "dark" })
      .eq("id", ctx.emp1.id)
      .select("theme")
      .single();
    expect(ownErr).toBeNull();
    expect(updateOwn?.theme).toBe("dark");

    // Another active employee cannot update emp1's theme
    await ctx.emp2.client.from("profiles").update({ theme: "light" }).eq("id", ctx.emp1.id);
    const { data: checkEmp1 } = await ctx.adminService
      .from("profiles")
      .select("theme")
      .eq("id", ctx.emp1.id)
      .single();
    expect(checkEmp1?.theme).toBe("dark");

    // Invalid theme rejected by check constraint
    const { error: badThemeErr } = await ctx.emp1.client
      .from("profiles")
      .update({ theme: "sepia" })
      .eq("id", ctx.emp1.id);
    expect(badThemeErr).not.toBeNull();

    // Disabled staff cannot update own theme
    await ctx.disabledEmp.client.from("profiles").update({ theme: "dark" }).eq("id", ctx.disabledEmp.id);
    const { data: checkDisabled } = await ctx.adminService
      .from("profiles")
      .select("theme")
      .eq("id", ctx.disabledEmp.id)
      .single();
    expect(checkDisabled?.theme).toBe("system");
  });
});
