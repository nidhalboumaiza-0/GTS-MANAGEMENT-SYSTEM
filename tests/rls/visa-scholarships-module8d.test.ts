import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runVisaScholarshipImport } from "@/features/visa-scholarships/importer";
import { makeTestTag } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Module 8D: visa, scholarships, student_files, reuse, and idempotency (isolated)", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod8d");
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("holds 19 visas and 65 scholarships, hides 2 ineligible entries, marks Rule 22 flags, and dry-runs cleanly", async () => {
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
      dryRun: true,
    });
    expect(rerun.visasTotal).toBe(19);
    expect(rerun.visasCreated).toBe(0);
    expect(rerun.scholarshipsTotal).toBe(65);
    expect(rerun.scholarshipsCreated).toBe(0);
    expect(rerun.problems).toHaveLength(0);
  }, 30000);

  it("enforces student_files RLS, reuses passport across files without duplicating storage_path, and never blocks application completion", async () => {
    // Create isolated visa type, 2 isolated scholarships, and an isolated yearly transcript type
    const visaCode = makeTestTag("visa_mod8d", ctx.runId);
    const sch1Name = makeTestTag("sch1_mod8d", ctx.runId);
    const sch2Name = makeTestTag("sch2_mod8d", ctx.runId);
    const yrCode = makeTestTag("yr_trans_mod8d", ctx.runId);
    const vExtraCode = makeTestTag("vform_mod8d", ctx.runId);

    const [visaIns, schIns, dtIns] = await Promise.all([
      ctx.adminService.from("visa_types").insert({ country_id: ctx.franceId, visa_type: visaCode, visa_name: visaCode, is_active: true }).select("id").single(),
      ctx.adminService.from("scholarships").insert([
        { name: sch1Name, country_id: ctx.franceId, is_active: true, is_mesrs: true },
        { name: sch2Name, country_id: ctx.franceId, is_active: true, is_mesrs: true },
      ]).select("id"),
      ctx.adminService.from("document_types").insert([
        { code: yrCode, name_fr: yrCode, name_en: yrCode, name_ar: yrCode, one_per_year: true, is_active: true },
        { code: vExtraCode, name_fr: vExtraCode, name_en: vExtraCode, name_ar: vExtraCode, one_per_year: false, is_active: true },
      ]).select("id, code"),
    ]);
    if (visaIns.data?.id) ctx.createdVisaTypeIds.push(visaIns.data.id);
    for (const s of schIns.data ?? []) ctx.createdScholarshipIds.push(s.id);
    for (const d of dtIns.data ?? []) ctx.createdDocTypeIds.push(d.id);
    expect(visaIns.error).toBeNull();
    expect(schIns.error).toBeNull();
    expect(dtIns.error).toBeNull();
    const visaId = visaIns.data!.id;
    const [sch1, sch2] = schIns.data!;
    const yrTypeId = dtIns.data!.find((d) => d.code === yrCode)!.id;
    const vExtraTypeId = dtIns.data!.find((d) => d.code === vExtraCode)!.id;

    await ctx.adminService.from("visa_requirements").insert([
      { visa_type_id: visaId, country_id: ctx.franceId, visa_type: visaCode, document_type_id: ctx.catalog.docTypes.passportId, source_label: "Passport" },
      { visa_type_id: visaId, country_id: ctx.franceId, visa_type: visaCode, document_type_id: vExtraTypeId, source_label: "Visa form" },
    ]);
    await ctx.adminService.from("scholarship_requirements").insert([
      { scholarship_id: sch1.id, document_type_id: ctx.catalog.docTypes.passportId, source_label: "Passport" },
      { scholarship_id: sch2.id, document_type_id: ctx.catalog.docTypes.passportId, source_label: "Passport" },
    ]);

    const { data: student, error: sErr } = await ctx.emp1.client
      .from("students")
      .insert({ first_name: "Yassine", last_name: makeTestTag("stu_mod8d", ctx.runId), country_id: ctx.franceId, level_id: ctx.masterId, created_by: ctx.emp1.id, assigned_to: ctx.emp1.id })
      .select("id")
      .single();
    expect(sErr).toBeNull();
    ctx.createdStudentIds.push(student!.id);

    // emp2 and disabled emp CANNOT create a visa file on emp1's student
    const emp2Visa = await ctx.emp2.client.rpc("create_visa_student_file", {
      p_student_id: student!.id,
      p_visa_type_id: visaId,
    });
    expect(emp2Visa.error).not.toBeNull();
    const disabledRead = await ctx.disabledEmp.client.from("student_files").select("id");
    expect(disabledRead.data ?? []).toHaveLength(0);

    // emp1 creates 1 visa file + 2 scholarship files
    const { data: visaFileId, error: vfErr } = await ctx.emp1.client.rpc("create_visa_student_file", {
      p_student_id: student!.id,
      p_visa_type_id: visaId,
    });
    expect(vfErr).toBeNull();

    const { data: schFile1 } = await ctx.emp1.client.rpc("create_scholarship_student_file", {
      p_student_id: student!.id,
      p_scholarship_id: sch1.id,
    });
    const { data: schFile2 } = await ctx.emp1.client.rpc("create_scholarship_student_file", {
      p_student_id: student!.id,
      p_scholarship_id: sch2.id,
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
    const { data: yrDoc, error: yrErr } = await ctx.emp1.client.rpc("add_yearly_student_document", {
      p_student_file_id: appFile!.id,
      p_document_type_id: yrTypeId,
      p_year_label: "2024-2025",
    });
    expect(yrErr).toBeNull();
    expect(yrDoc).toBeTruthy();

    // Upload passport once to Application file, validate all Application docs, and reuse in Visa
    const { data: appDocs } = await ctx.emp1.client
      .from("student_documents")
      .select("id, is_required, needs_translation, document_type_id")
      .eq("student_file_id", appFile!.id);
    const passportAppDoc = (appDocs ?? []).find(
      (d) => d.document_type_id === ctx.catalog.docTypes.passportId,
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

    // Even with Visa & Scholarship files open/incomplete, Application file + student status are 'completed'
    const { data: studentAfter } = await ctx.emp1.client
      .from("students")
      .select("status")
      .eq("id", student!.id)
      .single();
    expect(studentAfter?.status).toBe("completed");

    // Reuse passport in Visa file with 1 RPC call and verify identical storage_path
    const { data: visaPassportDoc } = await ctx.emp1.client
      .from("student_documents")
      .select("id")
      .eq("student_file_id", visaFileId!)
      .eq("document_type_id", ctx.catalog.docTypes.passportId)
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
