import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  attachFileRecord,
  setupRlsContext,
  teardownRlsContext,
  validateDocsList,
  type RlsTestContext,
} from "./rls-test-helpers";

describe("Database triggers: document lifecycle and checklist rules", () => {
  let ctx: RlsTestContext;

  beforeAll(async () => {
    ctx = await setupRlsContext("docs");
  }, 60000);

  afterAll(async () => {
    await teardownRlsContext(ctx);
  }, 60000);

  it("enforces status transitions (Rule 6) and auto-completes / reopens on rejection (Rule 7)", async () => {
    const { data: student } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Seif",
        last_name: "Trabelsi",
        country_id: ctx.franceId,
        level_id: ctx.masterId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    ctx.createdStudentIds.push(student!.id);

    const { data: docs } = await ctx.emp1.client
      .from("student_documents")
      .select("id, needs_translation")
      .eq("student_id", student!.id);

    const translationDoc = docs!.find((d) => d.needs_translation)!;
    const regularDocs = docs!.filter((d) => !d.needs_translation);

    const { error: noFileErr } = await ctx.emp1.client
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", regularDocs[0].id);
    expect(noFileErr).not.toBeNull();

    const { error: skipErr } = await ctx.emp1.client
      .from("student_documents")
      .update({ status: "validated" })
      .eq("id", regularDocs[0].id);
    expect(skipErr).not.toBeNull();

    await attachFileRecord(ctx.emp1.client, {
      studentId: student!.id,
      docId: translationDoc.id,
      uploadedBy: ctx.emp1.id,
      kind: "original",
    });

    await ctx.emp1.client
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", translationDoc.id);

    const { error: directValErr } = await ctx.emp1.client
      .from("student_documents")
      .update({ status: "validated" })
      .eq("id", translationDoc.id);
    expect(directValErr).not.toBeNull();

    await ctx.emp1.client
      .from("student_documents")
      .update({ status: "to_translate" })
      .eq("id", translationDoc.id);

    const { error: noTransErr } = await ctx.emp1.client
      .from("student_documents")
      .update({ status: "translated" })
      .eq("id", translationDoc.id);
    expect(noTransErr).not.toBeNull();

    await attachFileRecord(ctx.emp1.client, {
      studentId: student!.id,
      docId: translationDoc.id,
      uploadedBy: ctx.emp1.id,
      kind: "translation",
    });
    for (const s of ["translated", "validated"] as const) {
      const { error } = await ctx.emp1.client
        .from("student_documents")
        .update({ status: s })
        .eq("id", translationDoc.id);
      expect(error).toBeNull();
    }

    // Validate all non-translation docs
    await validateDocsList(
      ctx.emp1.client,
      student!.id,
      ctx.emp1.id,
      regularDocs.map((d) => d.id),
    );

    const { data: comp } = await ctx.emp1.client
      .from("students")
      .select("status")
      .eq("id", student!.id)
      .single();
    expect(comp!.status).toBe("completed");

    await ctx.emp1.client
      .from("student_documents")
      .update({ status: "rejected", rejection_reason: "Blurry scan" })
      .eq("id", regularDocs[0].id);

    const { data: reopened } = await ctx.emp1.client
      .from("students")
      .select("status")
      .eq("id", student!.id)
      .single();
    expect(reopened!.status).toBe("open");
  }, 30000);

  it("applies new requirement to open files only (Rule 8) and rebuilds on level change (Rule 9)", async () => {
    const { data: openStu } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Open",
        last_name: "Applicant",
        country_id: ctx.swissId,
        level_id: ctx.licenceId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    ctx.createdStudentIds.push(openStu!.id);

    const { data: compStu } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Completed",
        last_name: "Applicant",
        country_id: ctx.swissId,
        level_id: ctx.licenceId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    ctx.createdStudentIds.push(compStu!.id);

    const { data: compDocs } = await ctx.emp1.client
      .from("student_documents")
      .select("id")
      .eq("student_id", compStu!.id);
    await validateDocsList(
      ctx.emp1.client,
      compStu!.id,
      ctx.emp1.id,
      (compDocs ?? []).map((d) => d.id),
    );

    const { data: tempDoc } = await ctx.adminUser.client
      .from("document_types")
      .insert({
        code: `cv_${ctx.runId}`,
        name_fr: "CV",
        name_en: "CV",
        name_ar: "السيرة الذاتية",
      })
      .select("id")
      .single();
    ctx.tempDocTypeId = tempDoc!.id;

    const { data: tempReq } = await ctx.adminUser.client
      .from("requirements")
      .insert({
        country_id: ctx.swissId,
        level_id: ctx.licenceId,
        document_type_id: ctx.tempDocTypeId,
        needs_translation: false,
      })
      .select("id")
      .single();
    ctx.tempRequirementId = tempReq!.id;

    const [{ data: openAfter }, { data: compAfter }] = await Promise.all([
      ctx.emp1.client
        .from("student_documents")
        .select("document_type_id")
        .eq("student_id", openStu!.id),
      ctx.emp1.client
        .from("student_documents")
        .select("document_type_id")
        .eq("student_id", compStu!.id),
    ]);
    expect(openAfter!.map((d) => d.document_type_id)).toContain(ctx.tempDocTypeId);
    expect(compAfter!.map((d) => d.document_type_id)).not.toContain(ctx.tempDocTypeId);

    await ctx.adminUser.client
      .from("requirements")
      .delete()
      .eq("id", ctx.tempRequirementId);
    ctx.tempRequirementId = null;

    const { data: optDoc } = await ctx.emp1.client
      .from("student_documents")
      .select("is_required")
      .eq("student_id", openStu!.id)
      .eq("document_type_id", ctx.tempDocTypeId)
      .single();
    expect(optDoc!.is_required).toBe(false);

    await ctx.adminUser.client
      .from("students")
      .update({ level_id: ctx.masterId })
      .eq("id", compStu!.id);

    const { data: rebuiltDocs } = await ctx.adminUser.client
      .from("student_documents")
      .select("status, document_types(code)")
      .eq("student_id", compStu!.id);
    const bac = rebuiltDocs?.find(
      (d) =>
        (d.document_types as unknown as { code: string } | null)?.code ===
        "baccalaureate",
    );
    const dip = rebuiltDocs?.find(
      (d) =>
        (d.document_types as unknown as { code: string } | null)?.code ===
        "licence_diploma",
    );
    expect(bac?.status).toBe("validated");
    expect(dip?.status).toBe("missing");
  }, 30000);
});
