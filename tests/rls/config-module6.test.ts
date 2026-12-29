import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeTestTag } from "../helpers/test-prefix";
import {
  setupRlsContext,
  teardownRlsContext,
  validateDocsList,
  type RlsTestContext,
} from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Module 6 agency configuration, copy_requirements, and RLS (isolated)", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod6");
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("includes Germany, Portugal, Engineering, and Doctorate in the configuration tables", async () => {
    const [{ data: countries }, { data: levels }] = await Promise.all([
      ctx.adminUser.client.from("countries").select("code, name_fr, name_en, name_ar"),
      ctx.adminUser.client.from("levels").select("code, name_fr, name_en, name_ar"),
    ]);

    const codes = new Set((countries ?? []).map((c) => c.code));
    expect(codes.has("de")).toBe(true);
    expect(codes.has("pt")).toBe(true);
    expect(countries?.find((c) => c.code === "de")).toMatchObject({
      name_fr: "Allemagne",
      name_en: "Germany",
      name_ar: "ألمانيا",
    });

    const levelByCode = new Map((levels ?? []).map((l) => [l.code, l]));
    expect(levelByCode.get("ingenieur")).toMatchObject({
      name_fr: "Ingénieur",
      name_en: "Engineering",
      name_ar: "هندسة",
    });
    expect(levelByCode.get("doctorat")).toMatchObject({
      name_fr: "Doctorat",
      name_en: "Doctorate",
      name_ar: "دكتوراه",
    });
  });

  it("blocks non-admin employees from calling save_country_level_requirements and copy_requirements", async () => {
    const saveRes = await ctx.emp2.client.rpc("save_country_level_requirements", {
      p_country_id: ctx.swissId,
      p_level_id: ctx.licenceId,
      p_items: [],
    });
    expect(saveRes.error).not.toBeNull();

    const copyRes = await ctx.emp2.client.rpc("copy_requirements", {
      p_source_country_id: ctx.franceId,
      p_source_level_id: ctx.licenceId,
      p_mode: "add",
      p_targets: [{ country_id: ctx.swissId, level_id: ctx.licenceId }],
    });
    expect(copyRes.error).not.toBeNull();
  });

  it("copies isolated source country (all levels) to isolated target country in replace and add modes, updating only open files and logging activity", async () => {
    const extraCode = makeTestTag("mod6_extra", ctx.runId);
    const { data: docType, error: dtErr } = await ctx.adminService
      .from("document_types")
      .insert({
        code: extraCode,
        name_fr: `${extraCode}_fr`,
        name_en: `${extraCode}_en`,
        name_ar: `${extraCode}_ar`,
        is_active: true,
        sort_order: 999,
      })
      .select("id")
      .single();
    expect(dtErr).toBeNull();
    ctx.createdDocTypeIds.push(docType!.id);

    // Create two target-country Licence students: one stays open, one is completed first
    const { data: openStu, error: oErr } = await ctx.adminUser.client
      .from("students")
      .insert({
        first_name: "OpenTarget",
        last_name: makeTestTag("mod6_open", ctx.runId),
        country_id: ctx.swissId,
        level_id: ctx.licenceId,
        created_by: ctx.adminUser.id,
        assigned_to: ctx.emp2.id,
      })
      .select("id")
      .single();
    expect(oErr).toBeNull();

    const { data: doneStu, error: dErr } = await ctx.adminUser.client
      .from("students")
      .insert({
        first_name: "DoneTarget",
        last_name: makeTestTag("mod6_done", ctx.runId),
        country_id: ctx.swissId,
        level_id: ctx.licenceId,
        created_by: ctx.adminUser.id,
        assigned_to: ctx.emp2.id,
      })
      .select("id")
      .single();
    expect(dErr).toBeNull();
    ctx.createdStudentIds.push(openStu!.id, doneStu!.id);

    const { data: doneDocs } = await ctx.adminService
      .from("student_documents")
      .select("id")
      .eq("student_id", doneStu!.id);
    await validateDocsList(
      ctx.adminService,
      doneStu!.id,
      ctx.adminUser.id,
      (doneDocs ?? []).map((d) => d.id),
    );
    const { data: doneStatusCheck } = await ctx.adminService
      .from("students")
      .select("status")
      .eq("id", doneStu!.id)
      .single();
    expect(doneStatusCheck?.status).toBe("completed");

    // Add temp requirement to isolated source country Licence and copy to isolated target country
    const { data: srcReq, error: reqErr } = await ctx.adminUser.client
      .from("requirements")
      .insert({
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        document_type_id: docType!.id,
        needs_translation: true,
      })
      .select("id")
      .single();
    expect(reqErr).toBeNull();
    ctx.createdRequirementIds.push(srcReq!.id);

    const replaceRes = await ctx.adminUser.client.rpc("copy_requirements", {
      p_source_country_id: ctx.franceId,
      p_source_level_id: null as unknown as string,
      p_mode: "replace",
      p_targets: [{ country_id: ctx.swissId, level_id: null }],
    });
    expect(replaceRes.error).toBeNull();

    const [{ data: srcReqs }, { data: tgtReqs }] = await Promise.all([
      ctx.adminService
        .from("requirements")
        .select("level_id, document_type_id, needs_translation")
        .eq("country_id", ctx.franceId),
      ctx.adminService
        .from("requirements")
        .select("id, level_id, document_type_id, needs_translation")
        .eq("country_id", ctx.swissId),
    ]);

    const sortKey = (r: { level_id: string; document_type_id: string }) =>
      `${r.level_id}:${r.document_type_id}`;
    const srcList = (srcReqs ?? []).map((r) => ({ ...r })).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const tgtList = (tgtReqs ?? [])
      .map(({ level_id, document_type_id, needs_translation }) => ({ level_id, document_type_id, needs_translation }))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    expect(tgtList).toEqual(srcList);

    const [{ data: openDocsAfter }, { data: doneDocsAfter }, { data: doneStatusAfter }] =
      await Promise.all([
        ctx.adminService.from("student_documents").select("document_type_id, is_required").eq("student_id", openStu!.id),
        ctx.adminService.from("student_documents").select("document_type_id").eq("student_id", doneStu!.id),
        ctx.adminService.from("students").select("status").eq("id", doneStu!.id).single(),
      ]);

    expect(
      openDocsAfter?.some((d) => d.document_type_id === docType!.id && d.is_required),
    ).toBe(true);
    expect(
      doneDocsAfter?.some((d) => d.document_type_id === docType!.id),
    ).toBe(false);
    expect(doneStatusAfter?.status).toBe("completed");

    // Verify add mode preserves existing target settings
    const { error: updErr } = await ctx.adminUser.client
      .from("requirements")
      .update({ needs_translation: false })
      .eq("country_id", ctx.swissId)
      .eq("level_id", ctx.licenceId)
      .eq("document_type_id", docType!.id);
    expect(updErr).toBeNull();

    const addRes = await ctx.adminUser.client.rpc("copy_requirements", {
      p_source_country_id: ctx.franceId,
      p_source_level_id: ctx.licenceId,
      p_mode: "add",
      p_targets: [{ country_id: ctx.swissId, level_id: ctx.licenceId }],
    });
    expect(addRes.error).toBeNull();

    const { data: tgtTempAfterAdd } = await ctx.adminService
      .from("requirements")
      .select("needs_translation")
      .eq("country_id", ctx.swissId)
      .eq("level_id", ctx.licenceId)
      .eq("document_type_id", docType!.id)
      .single();
    expect(tgtTempAfterAdd?.needs_translation).toBe(false);

    const { data: logs } = await ctx.adminService
      .from("activity_log")
      .select("actor_id, action, entity")
      .eq("actor_id", ctx.adminUser.id)
      .eq("action", "requirements_copied");
    expect((logs ?? []).length).toBeGreaterThanOrEqual(2);
  });
});
