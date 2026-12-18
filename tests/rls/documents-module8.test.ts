import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  attachFileRecord,
  setupRlsContext,
  teardownRlsContext,
  type RlsTestContext,
} from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Module 8: documents RLS, Storage security, signed URL expiry, and Rule 6", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod8");
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("blocks another employee from uploading or removing Storage files while allowing owner", async () => {
    const { data: student, error: stuErr } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Lina",
        last_name: "StorageRls",
        country_id: ctx.franceId,
        level_id: ctx.masterId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    expect(stuErr).toBeNull();
    const studentId = student!.id;
    ctx.createdStudentIds.push(studentId);

    const { data: docs } = await ctx.emp1.client
      .from("student_documents")
      .select("id, needs_translation")
      .eq("student_id", studentId)
      .order("needs_translation", { ascending: true });
    const docId = docs![0].id;
    const validPath = `${studentId}/${docId}/${crypto.randomUUID()}.pdf`;

    // Another employee cannot create signed upload URL or insert document_files row
    const otherSigned = await ctx.emp2.client.storage
      .from("student-files")
      .createSignedUploadUrl(`${studentId}/${docId}/${crypto.randomUUID()}.pdf`);
    expect(otherSigned.error).not.toBeNull();

    const otherRowInsert = await ctx.emp2.client.from("document_files").insert({
      student_id: studentId,
      student_document_id: docId,
      kind: "original",
      storage_path: validPath,
      mime_type: "application/pdf",
      size: 100,
      uploaded_by: ctx.emp2.id,
    });
    expect(otherRowInsert.error).not.toBeNull();

    // Owning employee creates signed upload URL and uploads real PDF bytes
    const ownerTicket = await ctx.emp1.client.storage
      .from("student-files")
      .createSignedUploadUrl(validPath);
    expect(ownerTicket.error).toBeNull();

    const uploadRes = await ctx.emp1.client.storage
      .from("student-files")
      .uploadToSignedUrl(
        ownerTicket.data!.path,
        ownerTicket.data!.token,
        Buffer.from("%PDF-1.4\n%owner"),
        { contentType: "application/pdf" },
      );
    expect(uploadRes.error).toBeNull();
    ctx.createdStoragePaths.push(validPath);

    const { data: insertedFile, error: insertFileErr } = await ctx.emp1.client
      .from("document_files")
      .insert({
        student_id: studentId,
        student_document_id: docId,
        kind: "original",
        storage_path: validPath,
        mime_type: "application/pdf",
        size: 16,
        uploaded_by: ctx.emp1.id,
      })
      .select("id")
      .single();
    expect(insertFileErr).toBeNull();

    // Another employee cannot delete the Storage object or document_files row
    await ctx.emp2.client.storage.from("student-files").remove([validPath]);
    const stillThere = await ctx.emp1.client.storage
      .from("student-files")
      .createSignedUrl(validPath, 30);
    expect(stillThere.error).toBeNull();

    const otherDelete = await ctx.emp2.client
      .from("document_files")
      .delete()
      .eq("id", insertedFile!.id)
      .select("id");
    expect(otherDelete.data ?? []).toHaveLength(0);
  }, 20000);

  it("stops serving signed download URL after expiry, enforces translation rule, and reopens file on rejection", async () => {
    const { data: student } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Sami",
        last_name: "ChecklistRules",
        country_id: ctx.franceId,
        level_id: ctx.masterId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    const studentId = student!.id;
    ctx.createdStudentIds.push(studentId);

    const { data: docs } = await ctx.emp1.client
      .from("student_documents")
      .select("id, needs_translation")
      .eq("student_id", studentId);

    const translationDoc = docs!.find((d) => d.needs_translation)!;
    const regularDocs = docs!.filter((d) => !d.needs_translation);

    // Upload real file and verify short-lived signed download link expires cleanly
    const pdfPath = `${studentId}/${regularDocs[0].id}/${crypto.randomUUID()}.pdf`;
    await ctx.adminService.storage
      .from("student-files")
      .upload(pdfPath, Buffer.from("%PDF-1.4\n%exp"), {
        contentType: "application/pdf",
      });
    ctx.createdStoragePaths.push(pdfPath);

    const shortLink = await ctx.emp1.client.storage
      .from("student-files")
      .createSignedUrl(pdfPath, 2, { download: "doc.pdf" });
    expect(shortLink.error).toBeNull();

    const immediateResp = await fetch(shortLink.data!.signedUrl);
    expect(immediateResp.status).toBe(200);

    await new Promise((r) => setTimeout(r, 3200));
    const expiredResp = await fetch(shortLink.data!.signedUrl);
    expect(expiredResp.ok).toBe(false);

    // Validation of translation-required doc fails without translation file
    await attachFileRecord(ctx.emp1.client, {
      studentId,
      docId: translationDoc.id,
      uploadedBy: ctx.emp1.id,
      kind: "original",
    });
    await ctx.emp1.client
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", translationDoc.id);
    await ctx.emp1.client
      .from("student_documents")
      .update({ status: "to_translate" })
      .eq("id", translationDoc.id);

    const noTransValidate = await ctx.emp1.client
      .from("student_documents")
      .update({ status: "validated" })
      .eq("id", translationDoc.id);
    expect(noTransValidate.error).not.toBeNull();

    // Attaching translation allows translated -> validated, and validating all docs completes file
    await attachFileRecord(ctx.emp1.client, {
      studentId,
      docId: translationDoc.id,
      uploadedBy: ctx.emp1.id,
      kind: "translation",
    });
    await ctx.emp1.client
      .from("student_documents")
      .update({ status: "translated" })
      .eq("id", translationDoc.id);
    await ctx.emp1.client
      .from("student_documents")
      .update({ status: "validated" })
      .eq("id", translationDoc.id);

    for (const d of regularDocs) {
      await attachFileRecord(ctx.emp1.client, {
        studentId,
        docId: d.id,
        uploadedBy: ctx.emp1.id,
        kind: "original",
      });
      await ctx.emp1.client
        .from("student_documents")
        .update({ status: "received" })
        .eq("id", d.id);
      await ctx.emp1.client
        .from("student_documents")
        .update({ status: "validated" })
        .eq("id", d.id);
    }

    const completedRow = await ctx.emp1.client
      .from("students")
      .select("status")
      .eq("id", studentId)
      .single();
    expect(completedRow.data?.status).toBe("completed");

    // Rejecting a validated document reopens the completed file
    const rejectRes = await ctx.emp1.client
      .from("student_documents")
      .update({ status: "rejected", rejection_reason: "Blurry scan" })
      .eq("id", regularDocs[0].id);
    expect(rejectRes.error).toBeNull();

    const reopenedRow = await ctx.emp1.client
      .from("students")
      .select("status")
      .eq("id", studentId)
      .single();
    expect(reopenedRow.data?.status).toBe("open");
  }, 20000);
});
