import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertNoDbError } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
let countryId = "";
let levelA = "";
let levelB = "";
let docTypeId = "";
let univId = "";

describe("Stage 4: university per-level structured required documents", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("stage4");
    const tag = `zz_s4_${ctx.runId}`;

    const cRes = await ctx.adminService
      .from("countries")
      .insert({ code: `S4${String(ctx.runId).slice(-4)}`, name_fr: tag, name_en: tag, name_ar: tag, is_active: true })
      .select("id")
      .single();
    assertNoDbError("insert country", cRes.error);
    countryId = cRes.data!.id;

    const lRes = await ctx.adminService
      .from("levels")
      .insert([
        { code: `${tag}_la`, name_fr: "Niveau A", name_en: "Level A", name_ar: "أ", is_active: true, sort_order: 901 },
        { code: `${tag}_lb`, name_fr: "Niveau B", name_en: "Level B", name_ar: "ب", is_active: true, sort_order: 902 },
      ])
      .select("id");
    assertNoDbError("insert levels", lRes.error);
    levelA = lRes.data![0].id;
    levelB = lRes.data![1].id;

    const dtRes = await ctx.adminService
      .from("document_types")
      .insert({ code: `${tag}_doc`, name_fr: tag, name_en: tag, name_ar: tag, is_active: true })
      .select("id")
      .single();
    assertNoDbError("insert doc type", dtRes.error);
    docTypeId = dtRes.data!.id;

    const uRes = await ctx.adminService
      .from("universities")
      .insert({ name: `${tag}_univ`, country_id: countryId, kind: "university" })
      .select("id")
      .single();
    assertNoDbError("insert university", uRes.error);
    univId = uRes.data!.id;
  }, 60_000);

  afterAll(async () => {
    if (univId) {
      await ctx.adminService.from("activity_log").delete().eq("entity", "university_document_types").eq("entity_id", univId);
      await ctx.adminService.from("university_document_types").delete().eq("university_id", univId);
      await ctx.adminService.from("universities").delete().eq("id", univId);
    }
    if (docTypeId) await ctx.adminService.from("document_types").delete().eq("id", docTypeId);
    if (levelA || levelB) await ctx.adminService.from("levels").delete().in("id", [levelA, levelB].filter(Boolean));
    if (countryId) await ctx.adminService.from("countries").delete().eq("id", countryId);
    await teardownRlsContext(ctx);
  }, 60_000);

  it("refuses employees and lets admins save verified per-level docs isolated by level", async () => {
    const empCall = await ctx.emp1.client.rpc("save_university_level_documents", {
      p_university_id: univId,
      p_level_id: levelA,
      p_items: [{ document_type_id: docTypeId, needs_translation: true, note: "emp attempt", sort_order: 1 }],
      p_mark_verified: true,
    });
    expect(empCall.error).toBeTruthy();

    const adminCall = await ctx.adminUser.client.rpc("save_university_level_documents", {
      p_university_id: univId,
      p_level_id: levelA,
      p_items: [{ document_type_id: docTypeId, needs_translation: true, note: "Certified copy", sort_order: 1 }],
      p_mark_verified: true,
    });
    assertNoDbError("admin save_university_level_documents", adminCall.error);

    const rowsA = await ctx.emp1.client
      .from("university_document_types")
      .select("document_type_id, level_id, needs_translation, note, verified_by, verified_at")
      .eq("university_id", univId)
      .eq("level_id", levelA);
    assertNoDbError("select rowsA", rowsA.error);
    expect(rowsA.data).toHaveLength(1);
    expect(rowsA.data?.[0]).toMatchObject({
      document_type_id: docTypeId,
      level_id: levelA,
      needs_translation: true,
      note: "Certified copy",
      verified_by: ctx.adminUser.id,
    });
    expect(rowsA.data?.[0]?.verified_at).toBeTruthy();

    const rowsB = await ctx.adminUser.client
      .from("university_document_types")
      .select("id")
      .eq("university_id", univId)
      .eq("level_id", levelB);
    assertNoDbError("select rowsB", rowsB.error);
    expect(rowsB.data).toHaveLength(0);

    const logs = await ctx.adminService
      .from("activity_log")
      .select("actor_id, action, entity")
      .eq("entity", "university_document_types")
      .eq("entity_id", univId);
    assertNoDbError("select activity_log", logs.error);
    expect(logs.data).toHaveLength(1);
    expect(logs.data?.[0]?.actor_id).toBe(ctx.adminUser.id);
  });
});
