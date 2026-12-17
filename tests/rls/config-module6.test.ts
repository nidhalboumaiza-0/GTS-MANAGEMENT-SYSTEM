import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  setupRlsContext,
  teardownRlsContext,
  validateDocsList,
  type RlsTestContext,
} from "./rls-test-helpers";

let ctx: RlsTestContext;
let italyId = "";
let romaniaId = "";
const extraReqIds: string[] = [];

describe("Module 6 agency configuration, copy_requirements, and RLS", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod6");
    const { data: countries } = await ctx.adminService
      .from("countries")
      .select("id, code");
    italyId = countries?.find((c) => c.code === "it")?.id ?? "";
    romaniaId = countries?.find((c) => c.code === "ro")?.id ?? "";
  }, 30000);

  afterAll(async () => {
    if (extraReqIds.length > 0) {
      await ctx.adminService.from("requirements").delete().in("id", extraReqIds);
    }
    if (italyId && romaniaId) {
      // Restore Romania baseline (matching Italy seeded requirements) if mutated
      await ctx.adminUser.client.rpc("copy_requirements", {
        p_source_country_id: italyId,
        p_source_level_id: null as unknown as string,
        p_mode: "replace",
        p_targets: [{ country_id: romaniaId, level_id: null }],
      });
    }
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
      p_country_id: romaniaId,
      p_level_id: ctx.licenceId,
      p_items: [],
    });
    expect(saveRes.error).not.toBeNull();

    const copyRes = await ctx.emp2.client.rpc("copy_requirements", {
      p_source_country_id: italyId,
      p_source_level_id: ctx.licenceId,
      p_mode: "add",
      p_targets: [{ country_id: romaniaId, level_id: ctx.licenceId }],
    });
    expect(copyRes.error).not.toBeNull();
  });

  it("copies Italy (all levels) to Romania in replace and add modes, updating only open files and logging activity", async () => {
    const { data: docType, error: dtErr } = await ctx.adminService
      .from("document_types")
      .insert({
        code: `mod6_temp_${ctx.runId}`,
        name_fr: "Attestation Mod6",
        name_en: "Mod6 Certificate",
        name_ar: "شهادة اختبار",
        is_active: true,
        sort_order: 99,
      })
      .select("id")
      .single();
    expect(dtErr).toBeNull();
    ctx.tempDocTypeId = docType!.id;

    // Create two Romania Licence students: one stays open, one is completed first
    const { data: openStu } = await ctx.adminUser.client
      .from("students")
      .insert({
        first_name: "OpenRo",
        last_name: "Student",
        country_id: romaniaId,
        level_id: ctx.licenceId,
        created_by: ctx.adminUser.id,
        assigned_to: ctx.emp2.id,
      })
      .select("id")
      .single();
    const { data: doneStu } = await ctx.adminUser.client
      .from("students")
      .insert({
        first_name: "DoneRo",
        last_name: "Student",
        country_id: romaniaId,
        level_id: ctx.licenceId,
        created_by: ctx.adminUser.id,
        assigned_to: ctx.emp2.id,
      })
      .select("id")
      .single();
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

    // Add temp requirement to Italy Licence and verify replace copies all levels & affects only open student
    const { data: itReq } = await ctx.adminUser.client
      .from("requirements")
      .insert({
        country_id: italyId,
        level_id: ctx.licenceId,
        document_type_id: ctx.tempDocTypeId,
        needs_translation: true,
      })
      .select("id")
      .single();
    extraReqIds.push(itReq!.id);

    const replaceRes = await ctx.adminUser.client.rpc("copy_requirements", {
      p_source_country_id: italyId,
      p_source_level_id: null as unknown as string,
      p_mode: "replace",
      p_targets: [{ country_id: romaniaId, level_id: null }],
    });
    expect(replaceRes.error).toBeNull();

    const [{ data: itReqs }, { data: roReqs }] = await Promise.all([
      ctx.adminService
        .from("requirements")
        .select("level_id, document_type_id, needs_translation")
        .eq("country_id", italyId),
      ctx.adminService
        .from("requirements")
        .select("id, level_id, document_type_id, needs_translation")
        .eq("country_id", romaniaId),
    ]);
    for (const r of roReqs ?? []) {
      if (r.document_type_id === ctx.tempDocTypeId) extraReqIds.push(r.id);
    }

    const sortKey = (r: { level_id: string; document_type_id: string }) =>
      `${r.level_id}:${r.document_type_id}`;
    const itList = (itReqs ?? []).map((r) => ({ ...r })).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const roList = (roReqs ?? [])
      .map(({ level_id, document_type_id, needs_translation }) => ({ level_id, document_type_id, needs_translation }))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    expect(roList).toEqual(itList);

    const [{ data: openDocsAfter }, { data: doneDocsAfter }, { data: doneStatusAfter }] =
      await Promise.all([
        ctx.adminService.from("student_documents").select("document_type_id, is_required").eq("student_id", openStu!.id),
        ctx.adminService.from("student_documents").select("document_type_id").eq("student_id", doneStu!.id),
        ctx.adminService.from("students").select("status").eq("id", doneStu!.id).single(),
      ]);

    expect(
      openDocsAfter?.some((d) => d.document_type_id === ctx.tempDocTypeId && d.is_required),
    ).toBe(true);
    expect(
      doneDocsAfter?.some((d) => d.document_type_id === ctx.tempDocTypeId),
    ).toBe(false);
    expect(doneStatusAfter?.status).toBe("completed");

    // Verify add mode keeps existing target settings (set needs_translation=false on Romania temp doc, copy Italy needs_translation=true in add mode -> stays false)
    await ctx.adminUser.client
      .from("requirements")
      .update({ needs_translation: false })
      .eq("country_id", romaniaId)
      .eq("level_id", ctx.licenceId)
      .eq("document_type_id", ctx.tempDocTypeId);

    const addRes = await ctx.adminUser.client.rpc("copy_requirements", {
      p_source_country_id: italyId,
      p_source_level_id: ctx.licenceId,
      p_mode: "add",
      p_targets: [{ country_id: romaniaId, level_id: ctx.licenceId }],
    });
    expect(addRes.error).toBeNull();

    const { data: roTempAfterAdd } = await ctx.adminService
      .from("requirements")
      .select("needs_translation")
      .eq("country_id", romaniaId)
      .eq("level_id", ctx.licenceId)
      .eq("document_type_id", ctx.tempDocTypeId)
      .single();
    expect(roTempAfterAdd?.needs_translation).toBe(false);

    // Verify activity_log recorded requirements_copied with admin actor_id
    const { data: logs } = await ctx.adminService
      .from("activity_log")
      .select("actor_id, action, entity")
      .eq("actor_id", ctx.adminUser.id)
      .eq("action", "requirements_copied");
    expect((logs ?? []).length).toBeGreaterThanOrEqual(2);
  });
});
