import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { removeStorageFilesIfUnreferenced } from "@/lib/supabase/storage";
import { makeTestTag } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Module 8D review fix: deleting visa/scholarship file cleans up unshared Storage objects (isolated)", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod8dfix");
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("removes exclusive Storage file on secondary file deletion while keeping reused shared Storage file", async () => {
    const visaCode = makeTestTag("visa_mod8dfix", ctx.runId);
    const vFormCode = makeTestTag("vform_mod8dfix", ctx.runId);
    const [visaIns, dtIns] = await Promise.all([
      ctx.adminService
        .from("visa_types")
        .insert({ country_id: ctx.franceId, visa_type: visaCode, visa_name: visaCode, is_active: true })
        .select("id")
        .single(),
      ctx.adminService
        .from("document_types")
        .insert({ code: vFormCode, name_fr: vFormCode, name_en: vFormCode, name_ar: vFormCode, is_active: true })
        .select("id")
        .single(),
    ]);
    expect(visaIns.error).toBeNull();
    expect(dtIns.error).toBeNull();
    ctx.createdVisaTypeIds.push(visaIns.data!.id);
    ctx.createdDocTypeIds.push(dtIns.data!.id);

    await ctx.adminService.from("visa_requirements").insert([
      { visa_type_id: visaIns.data!.id, country_id: ctx.franceId, visa_type: visaCode, document_type_id: ctx.catalog.docTypes.passportId, source_label: "Passport" },
      { visa_type_id: visaIns.data!.id, country_id: ctx.franceId, visa_type: visaCode, document_type_id: dtIns.data!.id, source_label: "Visa form" },
    ]);

    const { data: student } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Nour",
        last_name: makeTestTag("cleanup_mod8dfix", ctx.runId),
        country_id: ctx.franceId,
        level_id: ctx.masterId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    ctx.createdStudentIds.push(student!.id);

    const { data: visaFileId } = await ctx.emp1.client.rpc("create_visa_student_file", {
      p_student_id: student!.id,
      p_visa_type_id: visaIns.data!.id,
    });
    const { data: appFile } = await ctx.emp1.client
      .from("student_files")
      .select("id")
      .eq("student_id", student!.id)
      .eq("kind", "application")
      .single();

    const [{ data: appPassport }, { data: visaDocs }] = await Promise.all([
      ctx.emp1.client
        .from("student_documents")
        .select("id")
        .eq("student_file_id", appFile!.id)
        .eq("document_type_id", ctx.catalog.docTypes.passportId)
        .single(),
      ctx.emp1.client
        .from("student_documents")
        .select("id, document_type_id")
        .eq("student_file_id", visaFileId!),
    ]);

    const visaPassport = (visaDocs ?? []).find((d) => d.document_type_id === ctx.catalog.docTypes.passportId);
    const visaForm = (visaDocs ?? []).find((d) => d.document_type_id === dtIns.data!.id);
    expect(appPassport).toBeTruthy();
    expect(visaPassport).toBeTruthy();
    expect(visaForm).toBeTruthy();

    const sharedPath = `${student!.id}/${appPassport!.id}/${crypto.randomUUID()}.pdf`;
    const exclusivePath = `${student!.id}/${visaForm!.id}/${crypto.randomUUID()}.pdf`;
    await ctx.adminService.storage
      .from("student-files")
      .upload(sharedPath, Buffer.from("%PDF-1.4\n%shared"), { contentType: "application/pdf" });
    await ctx.adminService.storage
      .from("student-files")
      .upload(exclusivePath, Buffer.from("%PDF-1.4\n%exclusive"), { contentType: "application/pdf" });
    ctx.createdStoragePaths.push(sharedPath, exclusivePath);

    await ctx.emp1.client.from("document_files").insert([
      {
        student_id: student!.id,
        student_document_id: appPassport!.id,
        kind: "original",
        storage_path: sharedPath,
        mime_type: "application/pdf",
        size: 512,
        uploaded_by: ctx.emp1.id,
      },
      {
        student_id: student!.id,
        student_document_id: visaPassport!.id,
        kind: "original",
        storage_path: sharedPath,
        mime_type: "application/pdf",
        size: 512,
        uploaded_by: ctx.emp1.id,
      },
      {
        student_id: student!.id,
        student_document_id: visaForm!.id,
        kind: "original",
        storage_path: exclusivePath,
        mime_type: "application/pdf",
        size: 512,
        uploaded_by: ctx.emp1.id,
      },
    ]);

    const { error: delErr } = await ctx.emp1.client.from("student_files").delete().eq("id", visaFileId!);
    expect(delErr).toBeNull();

    await removeStorageFilesIfUnreferenced(ctx.emp1.client, [sharedPath, exclusivePath]);

    const exclusiveSign = await ctx.adminService.storage.from("student-files").createSignedUrl(exclusivePath, 60);
    expect(exclusiveSign.error).not.toBeNull();
    const sharedSign = await ctx.adminService.storage.from("student-files").createSignedUrl(sharedPath, 60);
    expect(sharedSign.error).toBeNull();
  }, 30000);
});
