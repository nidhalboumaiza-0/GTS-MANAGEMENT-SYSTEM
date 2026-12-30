import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertNoDbError } from "../helpers/test-prefix";
import { attachFileRecord, setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

const REAL_COUNTRIES = ["fr", "es", "it", "ro", "ch", "pt", "de"] as const;
const REAL_LEVELS = ["licence", "master", "ingenieur", "doctorat"] as const;
const BASE_CODES = ["baccalaureate", "id_card", "passport"] as const;
const NOUR_ZOUARI_ID = "22775da0-e277-4d94-91e6-5a0fd5e1c25e";

let ctx: RlsTestContext;

async function getAppFileId(studentId: string): Promise<string> {
  const { data, error } = await ctx.adminService.from("student_files").select("id").eq("student_id", studentId).eq("kind", "application").single();
  assertNoDbError("getAppFileId", error);
  return data!.id;
}

async function createTestStudent(firstName: string, countryId: string, levelId: string): Promise<string> {
  const { data, error } = await ctx.adminService
    .from("students")
    .insert({ first_name: firstName, last_name: `S2_${ctx.runId}`, country_id: countryId, level_id: levelId, assigned_to: ctx.emp1.id, created_by: ctx.emp1.id })
    .select("id")
    .single();
  assertNoDbError(`createTestStudent(${firstName})`, error);
  ctx.createdStudentIds.push(data!.id);
  return data!.id;
}

describe("Stage 2: base_requirements, effective_requirements, Rule 8, and per-student overrides", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("stage2");
  }, 60_000);

  afterAll(async () => {
    await teardownRlsContext(ctx);
  }, 60_000);

  it("all 28 real (country, level) pairs have >= 3 base docs with zero duplicates", async () => {
    const [countriesRes, levelsRes] = await Promise.all([
      ctx.adminService.from("countries").select("id, code").in("code", [...REAL_COUNTRIES]),
      ctx.adminService.from("levels").select("id, code").in("code", [...REAL_LEVELS]),
    ]);
    assertNoDbError("countries", countriesRes.error);
    assertNoDbError("levels", levelsRes.error);
    expect(countriesRes.data?.length).toBe(7);
    expect(levelsRes.data?.length).toBe(4);

    for (const c of countriesRes.data ?? []) {
      for (const l of levelsRes.data ?? []) {
        const effRes = await ctx.emp1.client.rpc("effective_requirements", { p_country_id: c.id, p_level_id: l.id });
        assertNoDbError(`effective_requirements(${c.code}/${l.code})`, effRes.error);
        const codes = (effRes.data ?? []).map((r) => r.document_code);
        expect(new Set(codes).size).toBe(codes.length);
        for (const baseCode of BASE_CODES) expect(codes).toContain(baseCode);
      }
    }

    const payload = (countriesRes.data ?? []).flatMap((c) =>
      (levelsRes.data ?? []).map((l) => ({
        first_name: `zz_s2_${c.code}_${l.code}`,
        last_name: `${ctx.runId}`,
        country_id: c.id,
        level_id: l.id,
        assigned_to: ctx.emp1.id,
        created_by: ctx.emp1.id,
      })),
    );
    const insRes = await ctx.adminService.from("students").insert(payload).select("id");
    assertNoDbError("insert 28 students", insRes.error);
    const studentIds = (insRes.data ?? []).map((s) => s.id);
    ctx.createdStudentIds.push(...studentIds);

    const docsRes = await ctx.adminService.from("student_documents").select("student_id, document_type_id, document_types(code)").in("student_id", studentIds);
    assertNoDbError("docs for 28 students", docsRes.error);
    for (const sid of studentIds) {
      const sDocs = (docsRes.data ?? []).filter((d) => d.student_id === sid);
      const codes = sDocs.map((d) => (d.document_types as { code: string } | null)?.code ?? "");
      expect(new Set(sDocs.map((d) => d.document_type_id)).size).toBe(sDocs.length);
      for (const baseCode of BASE_CODES) expect(codes).toContain(baseCode);
    }
  }, 60_000);

  it("Nour Zouari (Germany / Master) shows the 3 base documents with zero duplicates", async () => {
    const appFileId = await getAppFileId(NOUR_ZOUARI_ID);
    const { data, error } = await ctx.adminService.from("student_documents").select("document_type_id, document_types(code)").eq("student_file_id", appFileId);
    assertNoDbError("nour docs", error);
    const codes = (data ?? []).map((d) => (d.document_types as { code: string } | null)?.code ?? "");
    expect(new Set((data ?? []).map((d) => d.document_type_id)).size).toBe(codes.length);
    for (const baseCode of BASE_CODES) expect(codes).toContain(baseCode);
  });

  it("Rule 8 removal deletes missing empty rows, keeps rows with files optional, and refuses deleting rows with files", async () => {
    const sOpenId = await createTestStudent(`zz_s2_open_${ctx.runId}`, ctx.catalog.c1Id, ctx.catalog.licId);
    const sFileId = await createTestStudent(`zz_s2_file_${ctx.runId}`, ctx.catalog.c1Id, ctx.catalog.licId);
    const openFileId = await getAppFileId(sOpenId);
    const fileStudentFileId = await getAppFileId(sFileId);

    const dtCode = `zz_s2_r8_${ctx.runId}`;
    const dtRes = await ctx.adminService.from("document_types").insert({ code: dtCode, name_fr: dtCode, name_en: dtCode, name_ar: dtCode, is_active: true, sort_order: 950, one_per_year: false, is_sensitive: false }).select("id").single();
    assertNoDbError("temp dt", dtRes.error);
    const dtId = dtRes.data!.id;
    ctx.createdDocTypeIds.push(dtId);

    const reqRes = await ctx.adminService.from("requirements").insert({ country_id: ctx.catalog.c1Id, level_id: ctx.catalog.licId, document_type_id: dtId, needs_translation: true }).select("id").single();
    assertNoDbError("temp req", reqRes.error);

    const { data: sFileDoc } = await ctx.adminService.from("student_documents").select("id").eq("student_file_id", fileStudentFileId).eq("document_type_id", dtId).single();
    await attachFileRecord(ctx.adminService, { studentId: sFileId, docId: sFileDoc!.id, uploadedBy: ctx.emp1.id, kind: "original" });
    assertNoDbError("mark received", (await ctx.adminService.from("student_documents").update({ status: "received" }).eq("id", sFileDoc!.id)).error);
    assertNoDbError("delete req", (await ctx.adminService.from("requirements").delete().eq("id", reqRes.data!.id)).error);

    const afterOpen = await ctx.adminService.from("student_documents").select("id").eq("student_file_id", openFileId).eq("document_type_id", dtId).maybeSingle();
    const afterFile = await ctx.adminService.from("student_documents").select("id, is_required, status").eq("student_file_id", fileStudentFileId).eq("document_type_id", dtId).maybeSingle();
    expect(afterOpen.data).toBeNull();
    expect(afterFile.data?.is_required).toBe(false);
    expect(afterFile.data?.status).toBe("received");
    expect((await ctx.adminService.from("student_documents").delete().eq("id", sFileDoc!.id)).error).not.toBeNull();
  }, 60_000);

  it("enforces per-student manual overrides, exclude/restore, inline admin type creation, non-owner refusal, and audit logs", async () => {
    const studentId = await createTestStudent(`zz_s2_ov_${ctx.runId}`, ctx.catalog.c1Id, ctx.catalog.licId);
    const fileId = await getAppFileId(studentId);

    const empType = await ctx.emp1.client.rpc("create_inline_document_type", { p_name_fr: `zz_s2_in_${ctx.runId}`, p_name_en: `zz_s2_in_${ctx.runId}`, p_name_ar: `zz_s2_in_${ctx.runId}` });
    expect(empType.error).not.toBeNull();

    const adminType = await ctx.adminUser.client.rpc("create_inline_document_type", { p_name_fr: `zz_s2_in_${ctx.runId}`, p_name_en: `zz_s2_in_${ctx.runId}`, p_name_ar: `zz_s2_in_${ctx.runId}` });
    assertNoDbError("admin inline type", adminType.error);
    const newTypeId = adminType.data!;
    ctx.createdDocTypeIds.push(newTypeId);

    expect((await ctx.emp2.client.rpc("add_manual_student_document", { p_student_file_id: fileId, p_document_type_id: newTypeId })).error).not.toBeNull();
    const addRes = await ctx.emp1.client.rpc("add_manual_student_document", { p_student_file_id: fileId, p_document_type_id: newTypeId, p_is_required: true, p_needs_translation: true, p_note: "Certified copy" });
    assertNoDbError("emp1 add manual", addRes.error);
    const docId = addRes.data!;

    expect((await ctx.emp1.client.rpc("set_student_document_excluded", { p_student_document_id: docId, p_excluded: true, p_reason: "   " })).error).not.toBeNull();
    assertNoDbError("emp1 exclude", (await ctx.emp1.client.rpc("set_student_document_excluded", { p_student_document_id: docId, p_excluded: true, p_reason: "Waived" })).error);
    assertNoDbError("emp1 restore", (await ctx.emp1.client.rpc("set_student_document_excluded", { p_student_document_id: docId, p_excluded: false })).error);
    assertNoDbError("emp1 remove manual", (await ctx.emp1.client.rpc("delete_manual_student_document", { p_student_document_id: docId })).error);

    const logRes = await ctx.adminService.from("activity_log").select("action").eq("student_id", studentId);
    assertNoDbError("activity_log", logRes.error);
    const actions = (logRes.data ?? []).map((r) => r.action);
    for (const expected of ["student_document_added", "student_document_excluded", "student_document_restored", "student_document_removed"]) {
      expect(actions).toContain(expected);
    }
  }, 60_000);
});
