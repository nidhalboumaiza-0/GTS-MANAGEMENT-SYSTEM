import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  setupRlsContext,
  teardownRlsContext,
  type RlsTestContext,
} from "./rls-test-helpers";

describe("Database RLS: roles, staff restrictions, and student ownership", () => {
  let ctx: RlsTestContext;

  beforeAll(async () => {
    ctx = await setupRlsContext("roles");
  }, 60000);

  afterAll(async () => {
    await teardownRlsContext(ctx);
  }, 60000);

  it("has seeded countries, levels, document types, and app_settings", async () => {
    const { data: countries } = await ctx.adminUser.client
      .from("countries")
      .select("code");
    expect(countries?.map((c) => c.code)).toEqual(
      expect.arrayContaining(["ch", "es", "fr", "it", "ro"]),
    );

    const { data: levels } = await ctx.adminUser.client
      .from("levels")
      .select("code");
    expect(levels?.map((l) => l.code)).toEqual(
      expect.arrayContaining(["licence", "master"]),
    );

    const { data: docTypes } = await ctx.adminUser.client
      .from("document_types")
      .select("code");
    expect(docTypes?.map((d) => d.code)).toEqual(
      expect.arrayContaining([
        "baccalaureate",
        "id_card",
        "licence_diploma",
        "passport",
        "income_declaration",
        "bank_statement",
        "blocked_account",
        "scholarship_letter",
      ]),
    );

    const { data: settings } = await ctx.adminUser.client
      .from("app_settings")
      .select("key, value");
    const map = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value]));
    expect(map.summary_language).toBe("ar");
    expect(map.email_retention_months).toBe(12);
  });

  it("disabled employee reads nothing and cannot mutate any data", async () => {
    const [c, p, s, l] = await Promise.all([
      ctx.disabledEmp.client.from("countries").select("id"),
      ctx.disabledEmp.client.from("profiles").select("id"),
      ctx.disabledEmp.client.from("students").select("id"),
      ctx.disabledEmp.client.from("activity_log").select("id"),
    ]);
    expect(c.data).toEqual([]);
    expect(p.data).toEqual([]);
    expect(s.data).toEqual([]);
    expect(l.data).toEqual([]);

    const { error: insertErr } = await ctx.disabledEmp.client
      .from("students")
      .insert({
        first_name: "Blocked",
        last_name: "User",
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        created_by: ctx.disabledEmp.id,
        assigned_to: ctx.disabledEmp.id,
      });
    expect(insertErr).not.toBeNull();
  });

  it("employee cannot change settings, countries, or read activity_log", async () => {
    const { error: settingErr } = await ctx.emp1.client
      .from("app_settings")
      .upsert({ key: "summary_language", value: "fr" });
    expect(settingErr).not.toBeNull();

    const { error: countryErr } = await ctx.emp1.client.from("countries").insert({
      code: `zz_test_blocked_${ctx.runId}`,
      name_fr: "Test",
      name_en: "Test",
      name_ar: "تجربة",
    });
    expect(countryErr).not.toBeNull();

    const { data: logs } = await ctx.emp1.client.from("activity_log").select("id");
    expect(logs).toEqual([]);
  });

  it("normalizes search_text, adds Master checklist, and enforces ownership", async () => {
    const { error: assignOtherErr } = await ctx.emp1.client.from("students").insert({
      first_name: "Wrong",
      last_name: "Assign",
      country_id: ctx.franceId,
      level_id: ctx.masterId,
      created_by: ctx.emp1.id,
      assigned_to: ctx.emp2.id,
    });
    expect(assignOtherErr).not.toBeNull();

    const { data: student, error: createErr } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Élodie",
        last_name: "Bénard",
        name_ar: "أحمد سلوى المكتبة",
        phone: "22123456",
        passport_number: "TN998877",
        country_id: ctx.franceId,
        level_id: ctx.masterId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id, status, search_text")
      .single();

    expect(createErr).toBeNull();
    ctx.createdStudentIds.push(student!.id);
    expect(student!.status).toBe("open");
    expect(student!.search_text).toContain("elodie benard");
    expect(student!.search_text).toContain("احمد سلوي المكتبه");

    const { data: docs } = await ctx.emp1.client
      .from("student_documents")
      .select("id, is_required, needs_translation, status, document_types(code)")
      .eq("student_id", student!.id);
    expect(docs!.length).toBeGreaterThanOrEqual(4);
    const licenceDoc = docs?.find(
      (d) =>
        (d.document_types as unknown as { code: string } | null)?.code ===
        ctx.catalog.docTypes.licenceDiplomaCode,
    );
    expect(licenceDoc?.is_required).toBe(true);
    expect(licenceDoc?.needs_translation).toBe(true);

    const { data: emp2Read } = await ctx.emp2.client
      .from("students")
      .select("id")
      .eq("id", student!.id);
    expect(emp2Read).toHaveLength(1);

    const { data: emp2UpdateStudent } = await ctx.emp2.client
      .from("students")
      .update({ phone: "99999999" })
      .eq("id", student!.id)
      .select("id");
    expect(emp2UpdateStudent).toEqual([]);

    const { data: emp2UpdateDoc } = await ctx.emp2.client
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", licenceDoc!.id)
      .select("id");
    expect(emp2UpdateDoc).toEqual([]);

    const { error: regDateErr } = await ctx.emp1.client
      .from("students")
      .update({ registered_on: "2025-01-01" })
      .eq("id", student!.id);
    expect(regDateErr).not.toBeNull();

    const { error: archiveErr } = await ctx.emp1.client
      .from("students")
      .update({ status: "archived" })
      .eq("id", student!.id);
    expect(archiveErr).not.toBeNull();
  }, 30000);
});
