import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMonthsToIsoDate, getTodayInTunis } from "@/features/students/passport-expiry";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
let emp1StudentId = "";
let emp2StudentId = "";
let univId = "";

function shiftDaysIso(daysDelta: number): string {
  const [y, m, d] = getTodayInTunis().split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, (d ?? 1) + daysDelta));
  return dt.toISOString().slice(0, 10);
}

describe("Module 10: dashboard aggregations and CSV export RLS", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod10");

    const { data: univ, error: uErr } = await ctx.adminService
      .from("universities")
      .insert({ name: `zz_test_uni_mod10_${ctx.runId}`, country_id: ctx.swissId })
      .select("id")
      .single();
    if (uErr || !univ) throw new Error(uErr?.message ?? "univ insert failed");
    univId = univ.id;
    ctx.createdUniversityIds.push(univId);

    const expiringDate = addMonthsToIsoDate(getTodayInTunis(), 2);
    const { data: s1, error: s1Err } = await ctx.adminService
      .from("students")
      .insert({
        first_name: "Nizar",
        last_name: `zz_test_mod10a_${ctx.runId}`,
        name_ar: "نزار التونسي",
        passport_number: `TN77${String(ctx.runId).slice(-4)}`,
        passport_expiry: expiringDate,
        country_id: ctx.swissId,
        level_id: ctx.masterId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    if (s1Err || !s1) throw new Error(s1Err?.message ?? "s1 insert failed");
    emp1StudentId = s1.id;
    ctx.createdStudentIds.push(emp1StudentId);

    const { data: s2, error: s2Err } = await ctx.adminService
      .from("students")
      .insert({
        first_name: "Lina",
        last_name: `zz_test_mod10b_${ctx.runId}`,
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        created_by: ctx.emp2.id,
        assigned_to: ctx.emp2.id,
      })
      .select("id")
      .single();
    if (s2Err || !s2) throw new Error(s2Err?.message ?? "s2 insert failed");
    emp2StudentId = s2.id;
    ctx.createdStudentIds.push(emp2StudentId);

    const { data: appRow } = await ctx.adminService
      .from("applications")
      .insert({ student_id: emp1StudentId, university_id: univId, status: "submitted", created_by: ctx.emp1.id })
      .select("id")
      .single();
    await ctx.adminService.from("application_fees").insert({
      student_id: emp1StudentId,
      application_id: appRow!.id,
      amount: 45500,
      currency: "TND",
      paid_on: shiftDaysIso(-40),
      paid_by: ctx.emp1.id,
      recorded_by: ctx.emp1.id,
    });
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("blocks employees and disabled staff from admin dashboard aggregations and CSV export RPCs", async () => {
    const [empAdminDash, empCsv, disAdminDash, disEmpDash, disCsv] = await Promise.all([
      ctx.emp1.client.rpc("get_admin_dashboard_data"),
      ctx.emp1.client.rpc("export_students_csv"),
      ctx.disabledEmp.client.rpc("get_admin_dashboard_data"),
      ctx.disabledEmp.client.rpc("get_employee_dashboard_data"),
      ctx.disabledEmp.client.rpc("export_students_csv"),
    ]);

    expect(empAdminDash.error).not.toBeNull();
    expect(empCsv.error).not.toBeNull();
    expect(disAdminDash.error).not.toBeNull();
    expect(disEmpDash.error).not.toBeNull();
    expect(disCsv.error).not.toBeNull();
  });

  it("scopes employee dashboard strictly to their own students and matches search_students counts", async () => {
    const [empDash, searchMine] = await Promise.all([
      ctx.emp1.client.rpc("get_employee_dashboard_data"),
      ctx.emp1.client.rpc("search_students", { p_tab: "mine" }),
    ]);
    expect(empDash.error).toBeNull();
    const dash = empDash.data as { totals: { total: number }; needs_attention: { overdue_fees: Array<{ student_id: string }> } };
    const mineTotal = (searchMine.data as { total_count: number }).total_count;
    expect(dash.totals.total).toBe(mineTotal);

    const overdueIds = dash.needs_attention.overdue_fees.map((r) => r.student_id);
    expect(overdueIds).toContain(emp1StudentId);
    expect(overdueIds).not.toContain(emp2StudentId);
  });

  it("returns matching admin totals, per-currency owed minor units, and masked passports in CSV export", async () => {
    const [adminDash, openSearch, csvRes] = await Promise.all([
      ctx.adminUser.client.rpc("get_admin_dashboard_data"),
      ctx.adminUser.client.rpc("search_students", { p_status: "open" }),
      ctx.adminUser.client.rpc("export_students_csv", { p_country_id: ctx.swissId }),
    ]);

    expect(adminDash.error).toBeNull();
    expect(csvRes.error).toBeNull();
    const dash = adminDash.data as {
      totals: { open: number };
      applications: { owed_by_currency: Array<{ currency: string; total_owed_minor: number }> };
    };
    expect(dash.totals.open).toBe((openSearch.data as { total_count: number }).total_count);
    const tndOwed = dash.applications.owed_by_currency.find((c) => c.currency === "TND");
    expect(tndOwed?.total_owed_minor).toBeGreaterThanOrEqual(45500);

    const exported = (csvRes.data ?? []).find((r) => r.id === emp1StudentId);
    expect(exported).toBeDefined();
    expect(exported?.name_ar).toBe("نزار التونسي");
    expect(exported?.masked_passport).toBe(`••••${String(ctx.runId).slice(-2)}`);
  });
});
