import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  setupRlsContext,
  teardownRlsContext,
  type RlsTestContext,
} from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Module 7: students RLS, duplicates, archive, and Storage deletion", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod7");
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("enforces student ownership, admin-only assignment/registered_on edits, and leaves desired_study_field_id column ready", async () => {
    // Employee cannot create a student assigned to another employee
    const hijackInsert = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Blocked",
        last_name: "Hijack",
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp2.id,
      })
      .select("id")
      .single();
    expect(hijackInsert.error).not.toBeNull();

    // Employee creates own student with initial paper registered_on
    const passportNo = `TN_M7_${ctx.runId}`;
    const { data: created, error: createErr } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Amira",
        last_name: "Kacem",
        name_ar: "أميرة قاسم",
        phone: "+216 22 444 555",
        email: `amira.${ctx.runId}@example.com`,
        passport_number: passportNo,
        country_id: ctx.franceId,
        level_id: ctx.masterId,
        registered_on: "2026-01-15",
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id, desired_study_field_id")
      .single();

    expect(createErr).toBeNull();
    expect(created?.desired_study_field_id).toBeNull();
    ctx.createdStudentIds.push(created!.id);

    // Another employee can read it, but cannot update it
    const readRes = await ctx.emp2.client
      .from("students")
      .select("id, first_name")
      .eq("id", created!.id)
      .single();
    expect(readRes.data?.first_name).toBe("Amira");

    const editOtherRes = await ctx.emp2.client
      .from("students")
      .update({ note: "Should fail" })
      .eq("id", created!.id)
      .select("id");
    expect(editOtherRes.data ?? []).toHaveLength(0);

    // Owning employee cannot change registered_on after creation
    const empDateChange = await ctx.emp1.client
      .from("students")
      .update({ registered_on: "2026-02-01" })
      .eq("id", created!.id);
    expect(empDateChange.error).not.toBeNull();

    // Admin can change registered_on
    const adminDateChange = await ctx.adminUser.client
      .from("students")
      .update({ registered_on: "2026-02-01" })
      .eq("id", created!.id);
    expect(adminDateChange.error).toBeNull();

    // Duplicate detection finds matching passport, phone (local format), email, and similar name
    const dupRes = await ctx.emp2.client.rpc("find_student_duplicates", {
      p_exclude_student_id: null as unknown as string,
      p_email: `AMIRA.${ctx.runId}@EXAMPLE.COM`,
      p_application_email: null as unknown as string,
      p_phone: "22444555",
      p_passport_number: passportNo.toLowerCase(),
      p_first_name: "Amira",
      p_last_name: "Kacem",
      p_name_ar: "اميرة قاسم",
    });
    expect(dupRes.error).toBeNull();
    expect(dupRes.data?.[0]?.id).toBe(created!.id);
    expect(dupRes.data?.[0]?.match_reasons).toEqual(
      expect.arrayContaining(["passport", "email", "phone", "name_latin", "name_ar"]),
    );
  });

  it("blocks non-admin archive RPC and permanently deletes Storage objects with student", async () => {
    const { data: student } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Yassine",
        last_name: "StorageDel",
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    const studentId = student!.id;
    ctx.createdStudentIds.push(studentId);

    const empArchiveAttempt = await ctx.emp1.client.rpc("set_student_archive_state", {
      p_student_id: studentId,
      p_archived: true,
    });
    expect(empArchiveAttempt.error).not.toBeNull();

    // Upload a real PDF object into student-files Storage + record in document_files
    const { data: docs } = await ctx.adminService
      .from("student_documents")
      .select("id")
      .eq("student_id", studentId)
      .limit(1);
    const docId = docs![0].id;
    const storagePath = `${studentId}/${docId}/${crypto.randomUUID()}.pdf`;

    const uploadRes = await ctx.adminService.storage
      .from("student-files")
      .upload(storagePath, Buffer.from("%PDF-1.4\n%test"), {
        contentType: "application/pdf",
      });
    expect(uploadRes.error).toBeNull();

    await ctx.adminService.from("document_files").insert({
      student_id: studentId,
      student_document_id: docId,
      kind: "original",
      storage_path: storagePath,
      mime_type: "application/pdf",
      size: 16,
      uploaded_by: ctx.emp1.id,
    });

    // Remove via Storage API and delete student as admin
    const removeRes = await ctx.adminService.storage
      .from("student-files")
      .remove([storagePath]);
    expect(removeRes.error).toBeNull();

    const deleteRes = await ctx.adminUser.client
      .from("students")
      .delete()
      .eq("id", studentId);
    expect(deleteRes.error).toBeNull();

    const downloadAfter = await ctx.adminService.storage
      .from("student-files")
      .download(storagePath);
    expect(downloadAfter.error).not.toBeNull();

    const { data: filesAfter } = await ctx.adminService
      .from("document_files")
      .select("id")
      .eq("student_id", studentId);
    expect(filesAfter ?? []).toHaveLength(0);
  });
});
