import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertNoDbError } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Stage 3: visa level filtering, hub admin guards, safe delete, and unassigned visa picker", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("stage3");
  }, 60_000);

  afterAll(async () => {
    await teardownRlsContext(ctx);
  }, 60_000);

  it("Bug 3.2: all 19 visa types map every raw_required_documents entry (zero dropped lines)", async () => {
    const [visasRes, reqsRes] = await Promise.all([
      ctx.adminService.from("visa_types").select("id, visa_type, docs_source_visa_type_id, raw_required_documents, countries(code)"),
      ctx.adminService.from("visa_requirements").select("visa_type_id, source_label"),
    ]);
    assertNoDbError("visas", visasRes.error);
    assertNoDbError("visa_reqs", reqsRes.error);
    expect(visasRes.data?.length).toBe(19);

    for (const v of visasRes.data ?? []) {
      if (v.docs_source_visa_type_id) continue;
      const raw = Array.isArray(v.raw_required_documents) ? v.raw_required_documents : [];
      const labels = new Set((reqsRes.data ?? []).filter((r) => r.visa_type_id === v.id).map((r) => (r.source_label ?? "").toLowerCase()));
      for (const item of raw) {
        const name = (typeof item === "string" ? item : String((item as { name?: string }).name ?? "")).toLowerCase();
        expect(labels.has(name), `${(v.countries as { code: string } | null)?.code}/${v.visa_type} missing "${name}"`).toBe(true);
      }
    }
  });

  it("Bug 3.1: Italy Licence visa student never receives licence_diploma or master_diploma; Ingenieur gets unmatched level rows optional", async () => {
    const [itRes, licRes, ingRes, vtRes] = await Promise.all([
      ctx.adminService.from("countries").select("id").eq("code", "it").single(),
      ctx.adminService.from("levels").select("id").eq("code", "licence").single(),
      ctx.adminService.from("levels").select("id").eq("code", "ingenieur").single(),
      ctx.adminService.from("visa_types").select("id").eq("visa_type", "long_stay_student"),
    ]);
    const itId = itRes.data!.id;
    const { data: itVisa } = await ctx.adminService.from("visa_types").select("id").eq("country_id", itId).eq("visa_type", "long_stay_student").single();
    expect(vtRes.data?.length).toBeGreaterThan(0);

    const { data: sLic } = await ctx.adminService.from("students").insert({ first_name: `zz_s3_lic_${ctx.runId}`, last_name: "Visa", country_id: itId, level_id: licRes.data!.id, assigned_to: ctx.emp1.id, created_by: ctx.emp1.id }).select("id").single();
    const { data: sIng } = await ctx.adminService.from("students").insert({ first_name: `zz_s3_ing_${ctx.runId}`, last_name: "Visa", country_id: itId, level_id: ingRes.data!.id, assigned_to: ctx.emp1.id, created_by: ctx.emp1.id }).select("id").single();
    ctx.createdStudentIds.push(sLic!.id, sIng!.id);

    const licFileRes = await ctx.emp1.client.rpc("create_visa_student_file", { p_student_id: sLic!.id, p_visa_type_id: itVisa!.id });
    assertNoDbError("create_visa lic", licFileRes.error);
    const { data: licDocs } = await ctx.adminService.from("student_documents").select("is_required, document_types(code)").eq("student_file_id", licFileRes.data!);
    const licCodes = (licDocs ?? []).map((d) => (d.document_types as { code: string } | null)?.code ?? "");
    expect(licCodes).toContain("baccalaureate");
    expect(licCodes).not.toContain("licence_diploma");
    expect(licCodes).not.toContain("master_diploma");

    const ingFileRes = await ctx.emp1.client.rpc("create_visa_student_file", { p_student_id: sIng!.id, p_visa_type_id: itVisa!.id });
    assertNoDbError("create_visa ing", ingFileRes.error);
    const { data: ingDocs } = await ctx.adminService.from("student_documents").select("is_required, document_types(code)").eq("student_file_id", ingFileRes.data!);
    const ingBac = (ingDocs ?? []).find((d) => (d.document_types as { code: string } | null)?.code === "baccalaureate");
    expect(ingBac?.is_required).toBe(false);
  }, 60_000);

  it("Bug 3.4 & admin-only guards: employee refused all hub RPCs; unused type deleted safely; unassigned visa file assigned", async () => {
    const unusedCode = `zz_s3_unused_${ctx.runId}`;
    const { data: unusedDt } = await ctx.adminService.from("document_types").insert({ code: unusedCode, name_fr: unusedCode, name_en: unusedCode, name_ar: unusedCode, is_active: true, sort_order: 960, one_per_year: false, is_sensitive: false }).select("id").single();
    ctx.createdDocTypeIds.push(unusedDt!.id);

    expect((await ctx.emp1.client.rpc("save_base_requirements", { p_items: [] })).error).not.toBeNull();
    expect((await ctx.emp1.client.rpc("safe_delete_document_type", { p_document_type_id: unusedDt!.id })).error).not.toBeNull();
    expect((await ctx.emp1.client.rpc("mark_requirement_list_verified", { p_list_kind: "base", p_verified: true })).error).not.toBeNull();

    // Admin cannot delete an in-use type, CAN delete unused type
    const { data: passDt } = await ctx.adminService.from("document_types").select("id").eq("code", "passport").single();
    expect((await ctx.adminUser.client.rpc("safe_delete_document_type", { p_document_type_id: passDt!.id })).error).not.toBeNull();
    assertNoDbError("safe_delete unused", (await ctx.adminUser.client.rpc("safe_delete_document_type", { p_document_type_id: unusedDt!.id })).error);
    ctx.createdDocTypeIds = ctx.createdDocTypeIds.filter((id) => id !== unusedDt!.id);

    // Bug 3.4: Swiss doctorate linked visa file with missing visa_type text and 0 docs gets populated via RPC
    const { data: chRes } = await ctx.adminService.from("countries").select("id").eq("code", "ch").single();
    const { data: chDocVisa } = await ctx.adminService.from("visa_types").select("id").eq("country_id", chRes!.id).eq("visa_type", "doctorate").single();
    const stuRes = await ctx.adminService.from("students").insert({ first_name: `zz_s3_un_${ctx.runId}`, last_name: "Visa", country_id: chRes!.id, level_id: ctx.catalog.licId, assigned_to: ctx.emp1.id, created_by: ctx.emp1.id }).select("id").single();
    assertNoDbError("insert ch student", stuRes.error);
    ctx.createdStudentIds.push(stuRes.data!.id);
    const sfRes = await ctx.adminService.from("student_files").insert({ student_id: stuRes.data!.id, kind: "visa", country_id: chRes!.id, visa_type_id: chDocVisa!.id, visa_type: null, status: "open", created_by: ctx.emp1.id }).select("id").single();
    assertNoDbError("insert empty linked visa file", sfRes.error);
    assertNoDbError("assign_visa_type", (await ctx.emp1.client.rpc("assign_visa_type_to_student_file", { p_student_file_id: sfRes.data!.id, p_visa_type_id: chDocVisa!.id })).error);
    const { data: assignedDocs } = await ctx.adminService.from("student_documents").select("id").eq("student_file_id", sfRes.data!.id);
    expect((assignedDocs ?? []).length).toBeGreaterThan(0);
  }, 60_000);
});
