import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runVisaScholarshipImport } from "@/features/visa-scholarships/importer";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Module 8D: visa, scholarships, student_files, reuse, and idempotency", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod8d");
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("holds 19 visas and 65 scholarships, hides 2 ineligible entries, marks Rule 22 flags, and re-runs idempotently", async () => {
    const [visasRes, schRes, dtRes] = await Promise.all([
      ctx.emp1.client.from("visa_types").select("id, country_id, visa_type, docs_source_visa_type_id"),
      ctx.emp1.client.from("scholarships").select("id, name, is_active, is_mesrs, eligibility_for_tunisians"),
      ctx.emp1.client.from("document_types").select("code, one_per_year, is_sensitive"),
    ]);
    expect(visasRes.data).toHaveLength(19);
    expect(schRes.data).toHaveLength(65);

    const inactive = (schRes.data ?? []).filter((s) => !s.is_active);
    expect(inactive).toHaveLength(2);
    expect(inactive.every((s) => s.eligibility_for_tunisians === "no")).toBe(true);
    expect((schRes.data ?? []).filter((s) => s.is_mesrs).length).toBe(3);

    const linkedNotesOnly = (visasRes.data ?? []).filter((v) => v.docs_source_visa_type_id !== null);
    expect(linkedNotesOnly).toHaveLength(5);

    const dtMap = new Map((dtRes.data ?? []).map((d) => [d.code, d]));
    expect(dtMap.get("licence_transcript")?.one_per_year).toBe(true);
    expect(dtMap.get("academic_transcript")?.one_per_year).toBe(true);
    expect(dtMap.get("income_declaration")?.is_sensitive).toBe(true);
    expect(dtMap.get("bank_statement")?.is_sensitive).toBe(true);
    expect(dtMap.get("blocked_account")?.is_sensitive).toBe(true);
    expect(dtMap.get("scholarship_letter")?.is_sensitive).toBe(true);

    const baseJson = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "supabase/data/tunisian_student_visa_scholarships.json"), "utf8"),
    ) as unknown;
    const additionsJson = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "supabase/data/tunisian_student_visa_scholarships_additions_2026-12-18.json"), "utf8"),
    ) as unknown;

    const rerun = await runVisaScholarshipImport({
      supabase: ctx.adminService,
      baseJson,
      additionsJson,
    });
    expect(rerun.visasTotal).toBe(19);
    expect(rerun.visasCreated).toBe(0);
    expect(rerun.visasUpdated).toBe(0);
    expect(rerun.scholarshipsTotal).toBe(65);
    expect(rerun.scholarshipsCreated).toBe(0);
    expect(rerun.scholarshipsUpdated).toBe(0);
    expect(rerun.problems).toHaveLength(0);
  }, 30000);

  it("enforces student_files RLS, reuses passport across files without duplicating storage_path, and never blocks application completion", async () => {
    const { data: student, error: sErr } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Yassine",
        last_name: `Mod8d${ctx.runId}`,
        country_id: ctx.franceId,
        level_id: ctx.masterId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    expect(sErr).toBeNull();
    ctx.createdStudentIds.push(student!.id);

    const { data: frVisa } = await ctx.emp1.client
      .from("visa_types")
      .select("id")
      .eq("country_id", ctx.franceId)
      .eq("visa_type", "long_stay_student")
      .single();

    const { data: mesrsSch } = await ctx.emp1.client
      .from("scholarships")
      .select("id")
      .eq("is_mesrs", true)
      .limit(2);
    expect(frVisa).toBeTruthy();
    expect((mesrsSch ?? []).length).toBe(2);

    // emp2 and disabled emp CANNOT create a visa file on emp1's student
    const emp2Visa = await ctx.emp2.client.rpc("create_visa_student_file", {
      p_student_id: student!.id,
      p_visa_type_id: frVisa!.id,
    });
    expect(emp2Visa.error).not.toBeNull();
    const disabledRead = await ctx.disabledEmp.client.from("student_files").select("id");
    expect(disabledRead.data ?? []).toHaveLength(0);

    // emp1 creates 1 visa file + 2 scholarship files
    const { data: visaFileId, error: vfErr } = await ctx.emp1.client.rpc("create_visa_student_file", {
      p_student_id: student!.id,
      p_visa_type_id: frVisa!.id,
    });
    expect(vfErr).toBeNull();

    const { data: schFile1 } = await ctx.emp1.client.rpc("create_scholarship_student_file", {
      p_student_id: student!.id,
      p_scholarship_id: mesrsSch![0].id,
    });
    const { data: schFile2 } = await ctx.emp1.client.rpc("create_scholarship_student_file", {
      p_student_id: student!.id,
      p_scholarship_id: mesrsSch![1].id,
    });
    expect(schFile1).toBeTruthy();
    expect(schFile2).toBeTruthy();

    // Add yearly transcript entry to Application file
    const { data: appFile } = await ctx.emp1.client
      .from("student_files")
      .select("id")
      .eq("student_id", student!.id)
      .eq("kind", "application")
      .single();
    const { data: transType } = await ctx.emp1.client
      .from("document_types")
      .select("id")
      .eq("code", "licence_transcript")
      .single();
    const { data: yrDoc, error: yrErr } = await ctx.emp1.client.rpc("add_yearly_student_document", {
      p_student_file_id: appFile!.id,
      p_document_type_id: transType!.id,
      p_year_label: "2024-2025",
    });
    expect(yrErr).toBeNull();
    expect(yrDoc).toBeTruthy();

    // Upload passport once to Application file, validate all Application docs, and reuse in Visa
    const { data: appDocs } = await ctx.emp1.client
      .from("student_documents")
      .select("id, is_required, needs_translation, document_types!inner(code)")
      .eq("student_file_id", appFile!.id);
    const passportAppDoc = (appDocs ?? []).find(
      (d) => (d.document_types as unknown as { code: string }).code === "passport",
    );
    expect(passportAppDoc).toBeTruthy();

    for (const d of appDocs ?? []) {
      if (!d.is_required) continue;
      const origPath = `${student!.id}/${d.id}/00000000-0000-4000-8000-000000000001.pdf`;
      await ctx.emp1.client.from("document_files").insert({
        student_id: student!.id,
        student_document_id: d.id,
        kind: "original",
        storage_path: origPath,
        mime_type: "application/pdf",
        size: 1024,
        uploaded_by: ctx.emp1.id,
      });
      await ctx.emp1.client.from("student_documents").update({ status: "received" }).eq("id", d.id);
      if (d.needs_translation) {
        const transPath = `${student!.id}/${d.id}/00000000-0000-4000-8000-000000000002.pdf`;
        await ctx.emp1.client.from("document_files").insert({
          student_id: student!.id,
          student_document_id: d.id,
          kind: "translation",
          storage_path: transPath,
          mime_type: "application/pdf",
          size: 1024,
          uploaded_by: ctx.emp1.id,
        });
        await ctx.emp1.client.from("student_documents").update({ status: "to_translate" }).eq("id", d.id);
        await ctx.emp1.client.from("student_documents").update({ status: "translated" }).eq("id", d.id);
      }
      await ctx.emp1.client.from("student_documents").update({ status: "validated" }).eq("id", d.id);
    }

    // Even with Visa & Scholarship files open/incomplete, Application file + student status are 'completed'!
    const { data: studentAfter } = await ctx.emp1.client
      .from("students")
      .select("status")
      .eq("id", student!.id)
      .single();
    expect(studentAfter?.status).toBe("completed");

    // Reuse passport in Visa file with 1 RPC call and verify identical storage_path (never uploaded twice)
    const { data: visaPassportDoc } = await ctx.emp1.client
      .from("student_documents")
      .select("id, document_types!inner(code)")
      .eq("student_file_id", visaFileId!)
      .eq("document_types.code", "passport")
      .single();
    const { data: linkedCount, error: reuseErr } = await ctx.emp1.client.rpc(
      "reuse_student_document_files",
      {
        p_target_student_document_id: visaPassportDoc!.id,
        p_source_student_document_id: passportAppDoc!.id,
      },
    );
    expect(reuseErr).toBeNull();
    expect(linkedCount).toBe(1);

    const { data: visaPassportAfter } = await ctx.emp1.client
      .from("student_documents")
      .select("status")
      .eq("id", visaPassportDoc!.id)
      .single();
    expect(visaPassportAfter?.status).toBe("validated");

    const { data: visaPassportFiles } = await ctx.emp1.client
      .from("document_files")
      .select("storage_path, reused_from_file_id")
      .eq("student_document_id", visaPassportDoc!.id);
    expect(visaPassportFiles).toHaveLength(1);
    expect(visaPassportFiles![0].storage_path).toBe(
      `${student!.id}/${passportAppDoc!.id}/00000000-0000-4000-8000-000000000001.pdf`,
    );
    expect(visaPassportFiles![0].reused_from_file_id).toBeTruthy();
  }, 30000);
});
