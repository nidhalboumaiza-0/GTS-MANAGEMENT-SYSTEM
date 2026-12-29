import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runUniversityImport } from "@/features/universities/importer";
import { makeTestTag } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;

async function fetchAllIds(
  table: "universities" | "study_fields",
): Promise<Array<{ id: string; source: string | null; source_key: string | null; offers_doctorate?: boolean; country_id?: string }>> {
  const { data } = await ctx.adminService.from(table).select("*");
  return (data ?? []) as Array<{ id: string; source: string | null; source_key: string | null; offers_doctorate?: boolean; country_id?: string }>;
}

describe("Module 8B: university catalog, importer idempotency, filters, and RLS (isolated)", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod8b");
  }, 30000);

  afterAll(async () => {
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

  it("keeps favourites private per staff user on an isolated university and blocks disabled employees", async () => {
    const { data: sampleUniv, error: suErr } = await ctx.adminService
      .from("universities")
      .insert({ name: makeTestTag("fav_uni_mod8b", ctx.runId), country_id: ctx.franceId, is_active: true })
      .select("id")
      .single();
    expect(suErr).toBeNull();
    ctx.createdUniversityIds.push(sampleUniv!.id);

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
      .insert({ name: makeTestTag("src_uni_mod8b", suffix), country_id: ctx.franceId, kind: "university", is_active: true, accepts_tunisian: true, offers_doctorate: false })
      .select("id")
      .single();
    const { data: u2, error: u2Err } = await ctx.emp1.client
      .from("universities")
      .insert({ name: makeTestTag("tgt_uni_mod8b", suffix), country_id: ctx.franceId, kind: "university", is_active: true, accepts_tunisian: true, offers_doctorate: false })
      .select("id")
      .single();
    expect(u1Err).toBeNull();
    expect(u2Err).toBeNull();
    ctx.createdUniversityIds.push(u1!.id, u2!.id);

    const empDeactivate = await ctx.emp1.client.from("universities").update({ is_active: false }).eq("id", u1!.id);
    expect(empDeactivate.error).not.toBeNull();

    const empMerge = await ctx.emp1.client.rpc("merge_universities", { p_source_id: u1!.id, p_target_id: u2!.id });
    expect(empMerge.error).not.toBeNull();

    const empField = await ctx.emp1.client.from("study_fields").insert({ code: makeTestTag("tmp_sf_mod8b", suffix), name_fr: "Test", name_en: "Test", name_ar: "اختبار" });
    expect(empField.error).not.toBeNull();

    const { error: repErr } = await ctx.emp1.client
      .from("university_reports")
      .insert({ university_id: u1!.id, reported_by: ctx.emp1.id, message: "Outdated link test", status: "open" });
    expect(repErr).toBeNull();

    const { error: admMergeErr } = await ctx.adminUser.client.rpc("merge_universities", { p_source_id: u1!.id, p_target_id: u2!.id });
    expect(admMergeErr).toBeNull();

    const { data: mergedSource } = await ctx.adminService.from("universities").select("is_active").eq("id", u1!.id).single();
    expect(mergedSource?.is_active).toBe(false);

    const admFieldCode = makeTestTag("adm_sf_mod8b", suffix);
    const { data: fieldRow, error: fErr } = await ctx.adminUser.client
      .from("study_fields")
      .insert({ code: admFieldCode, name_fr: admFieldCode, name_en: admFieldCode, name_ar: admFieldCode })
      .select("id")
      .single();
    expect(fErr).toBeNull();
    ctx.createdStudyFieldIds.push(fieldRow!.id);
  });
});
