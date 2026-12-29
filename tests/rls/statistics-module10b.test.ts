import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type RlsTestContext, setupRlsContext, teardownRlsContext } from "./rls-test-helpers";

describe("Module 10B: statistics RPC permissions, scoping, and RLS", () => {
  let ctx: RlsTestContext;
  let emp1StudentId = "";
  let emp2StudentId = "";

  beforeAll(async () => {
    ctx = await setupRlsContext("stats");
    const [s1, s2] = await Promise.all([
      ctx.emp1.client
        .from("students")
        .insert({
          first_name: "StatsEmp1",
          last_name: "One",
          country_id: ctx.franceId,
          level_id: ctx.licenceId,
          created_by: ctx.emp1.id,
          assigned_to: ctx.emp1.id,
          registered_on: "2026-12-10",
        })
        .select("id")
        .single(),
      ctx.emp2.client
        .from("students")
        .insert({
          first_name: "StatsEmp2",
          last_name: "Two",
          country_id: ctx.swissId,
          level_id: ctx.masterId,
          created_by: ctx.emp2.id,
          assigned_to: ctx.emp2.id,
          registered_on: "2026-12-10",
        })
        .select("id")
        .single(),
    ]);
    if (s1.error || !s1.data || s2.error || !s2.data) {
      throw new Error("Failed creating statistics test students");
    }
    emp1StudentId = s1.data.id;
    emp2StudentId = s2.data.id;
    ctx.createdStudentIds.push(emp1StudentId, emp2StudentId);
  });

  afterAll(async () => {
    await teardownRlsContext(ctx);
  });

  it("blocks employees from team statistics, blocks disabled staff, and scopes My statistics to own students", async () => {
    const [empTeam, empOwn, disRes, admTeam] = await Promise.all([
      ctx.emp1.client.rpc("get_statistics_data", { p_tab: "team", p_start: "2026-12-01", p_end: "2026-12-31" }),
      ctx.emp1.client.rpc("get_statistics_data", { p_tab: "overview", p_start: "2026-12-01", p_end: "2026-12-31", p_assigned_to: ctx.emp2.id }),
      ctx.disabledEmp.client.rpc("get_statistics_data", { p_tab: "overview", p_start: "2026-12-01", p_end: "2026-12-31" }),
      ctx.adminUser.client.rpc("get_statistics_data", { p_tab: "team", p_start: "2026-12-01", p_end: "2026-12-31" }),
    ]);

    expect(empTeam.error).not.toBeNull();
    expect(disRes.error).not.toBeNull();
    expect(empOwn.error).toBeNull();
    expect(admTeam.error).toBeNull();

    // Even if emp1 passes p_assigned_to = emp2.id, server scopes strictly to emp1's own 1 France student
    const ownPayload = empOwn.data as { kpi: { current: { registered: number } }; by_country: Array<{ code: string; count: number }> };
    expect(ownPayload.kpi.current.registered).toBe(1);
    expect(ownPayload.by_country).toHaveLength(1);
    expect(ownPayload.by_country[0].code).toBe(ctx.catalog.c1Code);
  });
});
