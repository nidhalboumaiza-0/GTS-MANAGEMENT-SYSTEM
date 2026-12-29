import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeTestTag } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

interface SearchRpcResult {
  total_count: number;
  month_counts: Array<{ month: string; count: number }>;
  items: Array<{
    id: string;
    first_name: string;
    last_name: string;
    name_ar: string | null;
    masked_passport: string | null;
    registered_on: string;
  }>;
}

let ctx: RlsTestContext;
let seifId = "";
let otherId = "";
let universityId = "";
let fieldId = "";

async function runSearch(
  client: RlsTestContext["emp1"]["client"],
  args: Record<string, unknown>,
): Promise<SearchRpcResult> {
  const { data, error } = await client.rpc("search_students", args);
  expect(error).toBeNull();
  return (data ?? { total_count: 0, month_counts: [], items: [] }) as unknown as SearchRpcResult;
}

describe("Module 9: search_students RPC, filters, Arabic/accent normalization, and RLS (isolated)", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod9");

    const fieldCode = makeTestTag("field_mod9", ctx.runId);
    const uniName = makeTestTag("uni_mod9", ctx.runId);
    const visaCode = makeTestTag("visa_mod9", ctx.runId);
    const schName = makeTestTag("sch_mod9", ctx.runId);

    const [fieldRes, univRes, visaRes, schRes] = await Promise.all([
      ctx.adminService
        .from("study_fields")
        .insert({ code: fieldCode, name_fr: fieldCode, name_en: fieldCode, name_ar: fieldCode, is_active: true })
        .select("id")
        .single(),
      ctx.adminService
        .from("universities")
        .insert({ name: uniName, country_id: ctx.swissId })
        .select("id")
        .single(),
      ctx.adminService
        .from("visa_types")
        .insert({ country_id: ctx.swissId, visa_type: visaCode, visa_name: visaCode, is_active: true })
        .select("id")
        .single(),
      ctx.adminService
        .from("scholarships")
        .insert({ name: schName, country_id: ctx.swissId, is_active: true })
        .select("id")
        .single(),
    ]);
    if (fieldRes.error || univRes.error || visaRes.error || schRes.error) {
      throw new Error(
        fieldRes.error?.message ?? univRes.error?.message ?? visaRes.error?.message ?? schRes.error?.message,
      );
    }
    fieldId = fieldRes.data!.id;
    universityId = univRes.data!.id;
    ctx.createdStudyFieldIds.push(fieldId);
    ctx.createdUniversityIds.push(universityId);
    ctx.createdVisaTypeIds.push(visaRes.data!.id);
    ctx.createdScholarshipIds.push(schRes.data!.id);

    await ctx.adminService.from("visa_requirements").insert({
      visa_type_id: visaRes.data!.id,
      country_id: ctx.swissId,
      visa_type: visaCode,
      document_type_id: ctx.catalog.docTypes.passportId,
      source_label: "Passport",
    });
    await ctx.adminService.from("scholarship_requirements").insert({
      scholarship_id: schRes.data!.id,
      document_type_id: ctx.catalog.docTypes.passportId,
      source_label: "Passport",
    });

    const { data: seif, error: seifErr } = await ctx.adminService
      .from("students")
      .insert({
        first_name: "Seïf",
        last_name: makeTestTag("benali_mod9", ctx.runId),
        name_ar: "سيف بن علي",
        phone: `+216 22 334 ${String(ctx.runId).slice(-3)}`,
        email: `zz-test-seif-${ctx.runId}@example.com`,
        passport_number: `TN9988${String(ctx.runId).slice(-4)}`,
        country_id: ctx.swissId,
        level_id: ctx.masterId,
        desired_study_field_id: fieldId,
        registered_on: "2027-01-15",
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    if (seifErr || !seif) throw new Error(seifErr?.message ?? "seif insert failed");
    seifId = seif.id;
    ctx.createdStudentIds.push(seifId);

    const { data: other, error: otherErr } = await ctx.adminService
      .from("students")
      .insert({
        first_name: "Yasmine",
        last_name: makeTestTag("other_mod9", ctx.runId),
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        registered_on: "2026-11-10",
        created_by: ctx.emp2.id,
        assigned_to: ctx.emp2.id,
      })
      .select("id")
      .single();
    if (otherErr || !other) throw new Error(otherErr?.message ?? "other insert failed");
    otherId = other.id;
    ctx.createdStudentIds.push(otherId);

    const { data: appRow, error: appErr } = await ctx.adminService
      .from("applications")
      .insert({ student_id: seifId, university_id: universityId, status: "submitted", created_by: ctx.emp1.id })
      .select("id")
      .single();
    if (appErr || !appRow) throw new Error(appErr?.message ?? "application insert failed");

    const { error: feeErr } = await ctx.adminService.from("application_fees").insert({
      student_id: seifId,
      application_id: appRow.id,
      amount: 15000,
      currency: "CHF",
      paid_by: ctx.emp1.id,
      recorded_by: ctx.emp1.id,
    });
    if (feeErr) throw new Error(feeErr.message);

    const [vfRes, sfRes] = await Promise.all([
      ctx.emp1.client.rpc("create_visa_student_file", { p_student_id: seifId, p_visa_type_id: visaRes.data!.id }),
      ctx.emp1.client.rpc("create_scholarship_student_file", { p_student_id: seifId, p_scholarship_id: schRes.data!.id }),
    ]);
    expect(vfRes.error).toBeNull();
    expect(sfRes.error).toBeNull();
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("filters isolated country + January 2027 + Master and computes month counts", async () => {
    const res = await runSearch(ctx.emp1.client, {
      p_country_id: ctx.swissId,
      p_year: 2027,
      p_month: 1,
      p_level_id: ctx.masterId,
    });
    expect(res.items.map((i) => i.id)).toContain(seifId);
    expect(res.items.map((i) => i.id)).not.toContain(otherId);
    expect(res.month_counts.some((m) => m.month === "2027-01" && m.count >= 1)).toBe(true);
  });

  it("matches partial unaccented, Arabic-normalized, phone digits, and passport with masked output", async () => {
    const suffix = String(ctx.runId).slice(-3);
    const passLast4 = String(ctx.runId).slice(-4);
    for (const q of ["sei", "سيف", "seïf", `22334${suffix}`, `TN9988${passLast4}`]) {
      const res = await runSearch(ctx.emp1.client, { p_country_id: ctx.swissId, p_q: q });
      const found = res.items.find((i) => i.id === seifId);
      expect(found, `Expected query '${q}' to match Seif`).toBeDefined();
      expect(found?.masked_passport).toBe(`••••${passLast4.slice(-2)}`);
    }
  });

  it("applies university, study field, application status, owed fees, visa, and scholarship filters", async () => {
    const hit = await runSearch(ctx.emp1.client, {
      p_university_id: universityId,
      p_field_id: fieldId,
      p_app_status: "submitted",
      p_owed_only: true,
      p_has_visa: true,
      p_visa_status: "open",
      p_has_scholarship: true,
    });
    expect(hit.items.map((i) => i.id)).toEqual([seifId]);

    const miss = await runSearch(ctx.emp1.client, {
      p_university_id: universityId,
      p_has_visa: false,
    });
    expect(miss.total_count).toBe(0);
  });

  it("returns zero results for a disabled staff member", async () => {
    const res = await runSearch(ctx.disabledEmp.client, { p_q: "seif" });
    expect(res.total_count).toBe(0);
    expect(res.items).toHaveLength(0);
  });
});
