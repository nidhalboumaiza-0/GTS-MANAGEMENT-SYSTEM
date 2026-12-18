import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runUniversityImport } from "@/features/universities/importer";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
const createdUniversityIds: string[] = [];
const createdReportIds: string[] = [];
let createdStudyFieldId: string | null = null;

async function fetchAllIds(
  table: "universities" | "study_fields",
): Promise<Array<{ id: string; source: string | null; source_key: string | null; offers_doctorate?: boolean; country_id?: string }>> {
  const { data } = await ctx.adminService.from(table).select("*");
  return (data ?? []) as Array<{ id: string; source: string | null; source_key: string | null; offers_doctorate?: boolean; country_id?: string }>;
}

describe("Module 8B: university catalog, importer idempotency, filters, and RLS", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod8b");
  }, 30000);

  afterAll(async () => {
    if (createdReportIds.length > 0) {
      await ctx.adminService.from("university_reports").delete().in("id", createdReportIds);
    }
    if (createdUniversityIds.length > 0) {
      await ctx.adminService.from("universities").delete().in("id", createdUniversityIds);
    }
    if (createdStudyFieldId) {
      await ctx.adminService.from("study_fields").delete().eq("id", createdStudyFieldId);
    }
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("contains all 411 imported universities and the 3 seeded platforms, and dry-run re-import changes nothing", async () => {
    const univRows = await fetchAllIds("universities");
    const importedCount = univRows.filter((u) => u.source === "universities_tunisian_students.json").length;
    const platformKeys = new Set(univRows.filter((u) => u.source_key?.startsWith("platform::")).map((u) => u.source_key));

    expect(importedCount).toBe(411);
    expect(platformKeys.has("platform::fr::campus-france")).toBe(true);
    expect(platformKeys.has("platform::it::universitaly")).toBe(true);
    expect(platformKeys.has("platform::de::uni-assist")).toBe(true);

    const filePath = path.resolve(process.cwd(), "supabase/data/universities_tunisian_students.json");
    const rawJson = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    const summary = await runUniversityImport({ supabase: ctx.adminService, rawJson, dryRun: true });
    expect(summary.totalParsed).toBe(411);
    expect(summary.created).toBe(0);
    expect(summary.updated).toBe(0);
    expect(summary.unchanged).toBe(411);
    expect(summary.unmappedSpecialties).toEqual([]);
  }, 30000);

  it("returns matching universities for Germany + Master + Computer Science and France + Doctorate", async () => {
    const [{ data: countries }, { data: levels }, { data: fields }] = await Promise.all([
      ctx.emp1.client.from("countries").select("id, code"),
      ctx.emp1.client.from("levels").select("id, code"),
      ctx.emp1.client.from("study_fields").select("id, code"),
    ]);
    const deId = countries?.find((c) => c.code === "de")?.id ?? "";
    const frId = countries?.find((c) => c.code === "fr")?.id ?? "";
    const masterId = levels?.find((l) => l.code === "master")?.id ?? "";
    const csId = fields?.find((f) => f.code === "computer_science")?.id ?? "";

    const [{ data: deMasterLinks }, { data: deCsLinks }, { data: frDoctorate }] = await Promise.all([
      ctx.emp1.client.from("university_levels").select("university_id").eq("level_id", masterId),
      ctx.emp1.client.from("university_study_fields").select("university_id").eq("study_field_id", csId),
      ctx.emp1.client.from("universities").select("id").eq("country_id", frId).eq("offers_doctorate", true).eq("is_active", true),
    ]);

    const deMasterSet = new Set((deMasterLinks ?? []).map((r) => r.university_id));
    const bothIds = (deCsLinks ?? []).map((r) => r.university_id).filter((id) => deMasterSet.has(id));
    const { data: deMatched } = await ctx.emp1.client.from("universities").select("id, name").eq("country_id", deId).eq("is_active", true).in("id", bothIds);

    expect((deMatched ?? []).length).toBeGreaterThan(5);
    expect((frDoctorate ?? []).length).toBeGreaterThan(5);
  });

  it("keeps favourites private per staff user and blocks disabled employees from reading the catalog", async () => {
    const { data: sampleUniv } = await ctx.emp1.client.from("universities").select("id").eq("is_active", true).limit(1).single();
    expect(sampleUniv).toBeTruthy();

    const favRes = await ctx.emp1.client.from("university_favourites").insert({ user_id: ctx.emp1.id, university_id: sampleUniv!.id });
    expect(favRes.error).toBeNull();

    const { data: emp2Read } = await ctx.emp2.client.from("university_favourites").select("*").eq("university_id", sampleUniv!.id);
    expect(emp2Read ?? []).toEqual([]);

    await ctx.emp2.client.from("university_favourites").delete().eq("user_id", ctx.emp1.id).eq("university_id", sampleUniv!.id);
    const { data: emp1Read } = await ctx.emp1.client.from("university_favourites").select("*").eq("university_id", sampleUniv!.id);
    expect((emp1Read ?? []).length).toBe(1);

    const { data: disabledRead } = await ctx.disabledEmp.client.from("universities").select("id").limit(5);
    expect(disabledRead ?? []).toEqual([]);
  });

  it("restricts deactivating, study-field editing, report handling, and merging to admins", async () => {
    const suffix = ctx.runId;
    const { data: u1, error: u1Err } = await ctx.emp1.client
      .from("universities")
      .insert({ name: `Temp Source ${suffix}`, country_id: ctx.franceId, kind: "university", is_active: true, accepts_tunisian: true, offers_doctorate: false })
      .select("id")
      .single();
    const { data: u2, error: u2Err } = await ctx.emp1.client
      .from("universities")
      .insert({ name: `Temp Target ${suffix}`, country_id: ctx.franceId, kind: "university", is_active: true, accepts_tunisian: true, offers_doctorate: false })
      .select("id")
      .single();
    expect(u1Err).toBeNull();
    expect(u2Err).toBeNull();
    createdUniversityIds.push(u1!.id, u2!.id);

    const empDeactivate = await ctx.emp1.client.from("universities").update({ is_active: false }).eq("id", u1!.id);
    expect(empDeactivate.error).not.toBeNull();

    const empMerge = await ctx.emp1.client.rpc("merge_universities", { p_source_id: u1!.id, p_target_id: u2!.id });
    expect(empMerge.error).not.toBeNull();

    const empField = await ctx.emp1.client.from("study_fields").insert({ code: `tmp_${suffix}`, name_fr: "Test", name_en: "Test", name_ar: "اختبار" });
    expect(empField.error).not.toBeNull();

    const { data: rep, error: repErr } = await ctx.emp1.client
      .from("university_reports")
      .insert({ university_id: u1!.id, reported_by: ctx.emp1.id, message: "Outdated link test", status: "open" })
      .select("id")
      .single();
    expect(repErr).toBeNull();
    createdReportIds.push(rep!.id);

    const { error: admMergeErr } = await ctx.adminUser.client.rpc("merge_universities", { p_source_id: u1!.id, p_target_id: u2!.id });
    expect(admMergeErr).toBeNull();

    const { data: mergedSource } = await ctx.adminService.from("universities").select("is_active").eq("id", u1!.id).single();
    expect(mergedSource?.is_active).toBe(false);

    const { data: fieldRow } = await ctx.adminUser.client
      .from("study_fields")
      .insert({ code: `adm_${suffix}`, name_fr: "Temp FR", name_en: "Temp EN", name_ar: "مؤقت" })
      .select("id")
      .single();
    createdStudyFieldId = fieldRow?.id ?? null;
    expect(createdStudyFieldId).toBeTruthy();
  });
});
