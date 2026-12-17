import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

function createAnonClient(): SupabaseClient<Database> {
  return createClient<Database>(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function attachFileRecord(
  client: SupabaseClient<Database>,
  opts: {
    studentId: string;
    docId: string;
    uploadedBy: string;
    kind: "original" | "translation";
  },
) {
  const { error } = await client.from("document_files").insert({
    student_id: opts.studentId,
    student_document_id: opts.docId,
    kind: opts.kind,
    storage_path: `${opts.studentId}/${opts.docId}/${crypto.randomUUID()}.pdf`,
    mime_type: "application/pdf",
    size: 1024,
    uploaded_by: opts.uploadedBy,
  });
  if (error) {
    throw new Error(`Failed attaching ${opts.kind} file record: ${error.message}`);
  }
}

async function createStaffUser(
  adminClient: SupabaseClient<Database>,
  opts: {
    email: string;
    password: string;
    fullName: string;
    role: "admin" | "employee";
    isActive: boolean;
    mustChangePassword?: boolean;
  },
): Promise<{ id: string; client: SupabaseClient<Database> }> {
  const { data: userData, error: userErr } =
    await adminClient.auth.admin.createUser({
      email: opts.email,
      password: opts.password,
      email_confirm: true,
    });
  if (userErr || !userData.user) {
    throw new Error(`Failed creating auth user ${opts.email}: ${userErr?.message}`);
  }

  const userId = userData.user.id;
  const { error: profErr } = await adminClient.from("profiles").insert({
    id: userId,
    full_name: opts.fullName,
    role: opts.role,
    is_active: opts.isActive,
    must_change_password: opts.mustChangePassword ?? false,
  });
  if (profErr) {
    throw new Error(`Failed creating profile ${opts.email}: ${profErr.message}`);
  }

  const client = createAnonClient();
  const { error: signInErr } = await client.auth.signInWithPassword({
    email: opts.email,
    password: opts.password,
  });
  if (signInErr) {
    throw new Error(`Failed signing in ${opts.email}: ${signInErr.message}`);
  }

  return { id: userId, client };
}

describe("Module 3: RLS, triggers, and Storage policies", () => {
  const runId = crypto.randomUUID().slice(0, 8);
  const testPassword = `TestPass!${runId}#2026`;

  let adminService: SupabaseClient<Database>;
  let adminUser: { id: string; client: SupabaseClient<Database> };
  let emp1: { id: string; client: SupabaseClient<Database> };
  let emp2: { id: string; client: SupabaseClient<Database> };
  let disabledEmp: { id: string; client: SupabaseClient<Database> };

  const createdStudentIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdStoragePaths: string[] = [];
  let tempDocTypeId: string | null = null;
  let tempRequirementId: string | null = null;

  let franceId = "";
  let swissId = "";
  let licenceId = "";
  let masterId = "";

  beforeAll(async () => {
    if (!supabaseUrl || !publishableKey || !secretKey) {
      throw new Error("Missing Supabase env vars in .env.local for RLS tests");
    }

    adminService = createClient<Database>(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    adminUser = await createStaffUser(adminService, {
      email: `rls-admin-${runId}@example.com`,
      password: testPassword,
      fullName: "Test Admin",
      role: "admin",
      isActive: true,
    });
    createdUserIds.push(adminUser.id);

    emp1 = await createStaffUser(adminService, {
      email: `rls-emp1-${runId}@example.com`,
      password: testPassword,
      fullName: "Test Employee 1",
      role: "employee",
      isActive: true,
      mustChangePassword: true,
    });
    createdUserIds.push(emp1.id);

    emp2 = await createStaffUser(adminService, {
      email: `rls-emp2-${runId}@example.com`,
      password: testPassword,
      fullName: "Test Employee 2",
      role: "employee",
      isActive: true,
    });
    createdUserIds.push(emp2.id);

    disabledEmp = await createStaffUser(adminService, {
      email: `rls-disabled-${runId}@example.com`,
      password: testPassword,
      fullName: "Test Disabled Employee",
      role: "employee",
      isActive: false,
    });
    createdUserIds.push(disabledEmp.id);

    const { data: countries } = await adminService
      .from("countries")
      .select("id, code");
    franceId = countries?.find((c) => c.code === "fr")?.id ?? "";
    swissId = countries?.find((c) => c.code === "ch")?.id ?? "";

    const { data: levels } = await adminService.from("levels").select("id, code");
    licenceId = levels?.find((l) => l.code === "licence")?.id ?? "";
    masterId = levels?.find((l) => l.code === "master")?.id ?? "";
  }, 60000);

  afterAll(async () => {
    try {
      if (createdStoragePaths.length > 0) {
        await adminService.storage
          .from("student-files")
          .remove(createdStoragePaths);
      }
      if (tempRequirementId) {
        await adminService
          .from("requirements")
          .delete()
          .eq("id", tempRequirementId);
      }
      if (createdStudentIds.length > 0) {
        await adminService
          .from("students")
          .delete()
          .in("id", createdStudentIds);
      }
      if (tempDocTypeId) {
        await adminService
          .from("document_types")
          .delete()
          .eq("id", tempDocTypeId);
      }
      for (const userId of createdUserIds) {
        await adminService
          .from("activity_log")
          .delete()
          .eq("actor_id", userId);
        await adminService.auth.admin.deleteUser(userId);
      }
    } catch (err) {
      console.error("Cleanup error:", err);
    }
  }, 60000);

  it("has seeded countries, levels, document types, requirements, and app_settings", async () => {
    const { data: countries } = await adminUser.client
      .from("countries")
      .select("code");
    expect(countries?.map((c) => c.code).sort()).toEqual([
      "ch",
      "es",
      "fr",
      "it",
      "ro",
    ]);

    const { data: levels } = await adminUser.client
      .from("levels")
      .select("code");
    expect(levels?.map((l) => l.code).sort()).toEqual(["licence", "master"]);

    const { data: docTypes } = await adminUser.client
      .from("document_types")
      .select("code");
    expect(docTypes?.map((d) => d.code).sort()).toEqual([
      "baccalaureate",
      "id_card",
      "licence_diploma",
      "passport",
    ]);

    const { data: settings } = await adminUser.client
      .from("app_settings")
      .select("key, value");
    const settingsMap = Object.fromEntries(
      (settings ?? []).map((s) => [s.key, s.value]),
    );
    expect(settingsMap.summary_language).toBe("ar");
    expect(settingsMap.email_retention_months).toBe(12);
  });

  it("disabled employee reads nothing and cannot mutate any data", async () => {
    const { data: countries } = await disabledEmp.client
      .from("countries")
      .select("id");
    expect(countries).toEqual([]);

    const { data: profiles } = await disabledEmp.client
      .from("profiles")
      .select("id");
    expect(profiles).toEqual([]);

    const { data: students } = await disabledEmp.client
      .from("students")
      .select("id");
    expect(students).toEqual([]);

    const { data: logs } = await disabledEmp.client
      .from("activity_log")
      .select("id");
    expect(logs).toEqual([]);

    const { error: insertErr } = await disabledEmp.client
      .from("students")
      .insert({
        first_name: "Blocked",
        last_name: "User",
        country_id: franceId,
        level_id: licenceId,
        created_by: disabledEmp.id,
        assigned_to: disabledEmp.id,
      });
    expect(insertErr).not.toBeNull();
  });

  it("employee cannot change settings, requirements, or read activity_log", async () => {
    const { error: settingErr } = await emp1.client
      .from("app_settings")
      .upsert({ key: "summary_language", value: "fr" });
    expect(settingErr).not.toBeNull();

    const { error: countryErr } = await emp1.client.from("countries").insert({
      code: `zz_${runId}`,
      name_fr: "Test",
      name_en: "Test",
      name_ar: "تجربة",
    });
    expect(countryErr).not.toBeNull();

    const { data: logs } = await emp1.client
      .from("activity_log")
      .select("id");
    expect(logs).toEqual([]);
  });

  it("Master student gets Licence diploma with translation, normalizes search_text, and enforces ownership", async () => {
    // Employee 1 cannot insert a student assigned to Employee 2
    const { error: assignOtherErr } = await emp1.client.from("students").insert({
      first_name: "Wrong",
      last_name: "Assign",
      country_id: franceId,
      level_id: masterId,
      created_by: emp1.id,
      assigned_to: emp2.id,
    });
    expect(assignOtherErr).not.toBeNull();

    // Employee 1 creates a Master student assigned to self
    const { data: student, error: createErr } = await emp1.client
      .from("students")
      .insert({
        first_name: "Élodie",
        last_name: "Bénard",
        name_ar: "أحمد سلوى المكتبة",
        phone: "22123456",
        passport_number: "TN998877",
        country_id: franceId,
        level_id: masterId,
        created_by: emp1.id,
        assigned_to: emp1.id,
      })
      .select("id, status, search_text")
      .single();

    expect(createErr).toBeNull();
    expect(student).not.toBeNull();
    createdStudentIds.push(student!.id);
    expect(student!.status).toBe("open");
    expect(student!.search_text).toContain("elodie benard");
    expect(student!.search_text).toContain("احمد سلوي المكتبه");

    // Master student has 4 required docs including licence_diploma with needs_translation=true
    const { data: docs } = await emp1.client
      .from("student_documents")
      .select("id, is_required, needs_translation, status, document_types(code)")
      .eq("student_id", student!.id);

    expect(docs).toHaveLength(4);
    const licenceDoc = docs?.find(
      (d) =>
        (d.document_types as unknown as { code: string } | null)?.code ===
        "licence_diploma",
    );
    expect(licenceDoc).toBeDefined();
    expect(licenceDoc!.is_required).toBe(true);
    expect(licenceDoc!.needs_translation).toBe(true);
    expect(licenceDoc!.status).toBe("missing");

    // Employee 2 can read Employee 1's student, but cannot edit it or its documents
    const { data: emp2Read } = await emp2.client
      .from("students")
      .select("id")
      .eq("id", student!.id);
    expect(emp2Read).toHaveLength(1);

    const { data: emp2UpdateStudent } = await emp2.client
      .from("students")
      .update({ phone: "99999999" })
      .eq("id", student!.id)
      .select("id");
    expect(emp2UpdateStudent).toEqual([]);

    const { data: emp2UpdateDoc } = await emp2.client
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", licenceDoc!.id)
      .select("id");
    expect(emp2UpdateDoc).toEqual([]);

    // Employee 1 cannot change registered_on, assigned_to, or status directly
    const { error: regDateErr } = await emp1.client
      .from("students")
      .update({ registered_on: "2025-01-01" })
      .eq("id", student!.id);
    expect(regDateErr).not.toBeNull();

    const { error: archiveErr } = await emp1.client
      .from("students")
      .update({ status: "archived" })
      .eq("id", student!.id);
    expect(archiveErr).not.toBeNull();
  }, 30000);

  it("enforces status transitions (Rule 6) and auto-completes / reopens on rejection (Rule 7)", async () => {
    const { data: student } = await emp1.client
      .from("students")
      .insert({
        first_name: "Seif",
        last_name: "Trabelsi",
        country_id: franceId,
        level_id: masterId,
        created_by: emp1.id,
        assigned_to: emp1.id,
      })
      .select("id")
      .single();
    createdStudentIds.push(student!.id);

    const { data: docs } = await emp1.client
      .from("student_documents")
      .select("id, needs_translation")
      .eq("student_id", student!.id);

    const translationDoc = docs!.find((d) => d.needs_translation)!;
    const regularDocs = docs!.filter((d) => !d.needs_translation);

    // Forbidden: missing -> received without an original file
    const { error: noFileRecErr } = await emp1.client
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", regularDocs[0].id);
    expect(noFileRecErr).not.toBeNull();

    // Forbidden: missing -> validated
    const { error: skipToValErr } = await emp1.client
      .from("student_documents")
      .update({ status: "validated" })
      .eq("id", regularDocs[0].id);
    expect(skipToValErr).not.toBeNull();

    // Attach original file to translationDoc, then move to received
    await attachFileRecord(emp1.client, {
      studentId: student!.id,
      docId: translationDoc.id,
      uploadedBy: emp1.id,
      kind: "original",
    });

    const { error: transRecErr } = await emp1.client
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", translationDoc.id);
    expect(transRecErr).toBeNull();

    // Forbidden: received -> validated when needs_translation=true
    const { error: directValErr } = await emp1.client
      .from("student_documents")
      .update({ status: "validated" })
      .eq("id", translationDoc.id);
    expect(directValErr).not.toBeNull();

    // Move to to_translate, then verify to_translate -> translated fails without translation file
    const { error: toTransErr } = await emp1.client
      .from("student_documents")
      .update({ status: "to_translate" })
      .eq("id", translationDoc.id);
    expect(toTransErr).toBeNull();

    const { error: noTransFileErr } = await emp1.client
      .from("student_documents")
      .update({ status: "translated" })
      .eq("id", translationDoc.id);
    expect(noTransFileErr).not.toBeNull();

    // Attach translation file, then translated -> validated succeeds
    await attachFileRecord(emp1.client, {
      studentId: student!.id,
      docId: translationDoc.id,
      uploadedBy: emp1.id,
      kind: "translation",
    });

    for (const nextStatus of ["translated", "validated"] as const) {
      const { error } = await emp1.client
        .from("student_documents")
        .update({ status: nextStatus })
        .eq("id", translationDoc.id);
      expect(error).toBeNull();
    }

    // Validate all non-translation docs: attach original -> received -> validated
    for (const doc of regularDocs) {
      await attachFileRecord(emp1.client, {
        studentId: student!.id,
        docId: doc.id,
        uploadedBy: emp1.id,
        kind: "original",
      });
      await emp1.client
        .from("student_documents")
        .update({ status: "received" })
        .eq("id", doc.id);
      await emp1.client
        .from("student_documents")
        .update({ status: "validated" })
        .eq("id", doc.id);
    }

    // Student automatically becomes 'completed'
    const { data: completedStudent } = await emp1.client
      .from("students")
      .select("status")
      .eq("id", student!.id)
      .single();
    expect(completedStudent!.status).toBe("completed");

    // Rejecting a validated document automatically reopens the student file
    const { error: rejectErr } = await emp1.client
      .from("student_documents")
      .update({ status: "rejected", rejection_reason: "Blurry scan" })
      .eq("id", regularDocs[0].id);
    expect(rejectErr).toBeNull();

    const { data: reopenedStudent } = await emp1.client
      .from("students")
      .select("status")
      .eq("id", student!.id)
      .single();
    expect(reopenedStudent!.status).toBe("open");
  }, 30000);

  it("applies new requirement to open files only (Rule 8) and rebuilds on level change (Rule 9)", async () => {
    // Create an open student and a completed student for (Switzerland, Licence)
    const { data: openStu } = await emp1.client
      .from("students")
      .insert({
        first_name: "Open",
        last_name: "Applicant",
        country_id: swissId,
        level_id: licenceId,
        created_by: emp1.id,
        assigned_to: emp1.id,
      })
      .select("id")
      .single();
    createdStudentIds.push(openStu!.id);

    const { data: compStu } = await emp1.client
      .from("students")
      .insert({
        first_name: "Completed",
        last_name: "Applicant",
        country_id: swissId,
        level_id: licenceId,
        created_by: emp1.id,
        assigned_to: emp1.id,
      })
      .select("id")
      .single();
    createdStudentIds.push(compStu!.id);

    // Complete compStu
    const { data: compDocs } = await emp1.client
      .from("student_documents")
      .select("id")
      .eq("student_id", compStu!.id);
    for (const d of compDocs!) {
      await attachFileRecord(emp1.client, {
        studentId: compStu!.id,
        docId: d.id,
        uploadedBy: emp1.id,
        kind: "original",
      });
      await emp1.client
        .from("student_documents")
        .update({ status: "received" })
        .eq("id", d.id);
      await emp1.client
        .from("student_documents")
        .update({ status: "validated" })
        .eq("id", d.id);
    }

    const { data: compStatusBefore } = await emp1.client
      .from("students")
      .select("status")
      .eq("id", compStu!.id)
      .single();
    expect(compStatusBefore!.status).toBe("completed");

    // Admin adds a new requirement for (Switzerland, Licence)
    const { data: tempDoc } = await adminUser.client
      .from("document_types")
      .insert({
        code: `cv_${runId}`,
        name_fr: "CV",
        name_en: "CV",
        name_ar: "السيرة الذاتية",
      })
      .select("id")
      .single();
    tempDocTypeId = tempDoc!.id;

    const { data: tempReq } = await adminUser.client
      .from("requirements")
      .insert({
        country_id: swissId,
        level_id: licenceId,
        document_type_id: tempDocTypeId,
        needs_translation: false,
      })
      .select("id")
      .single();
    tempRequirementId = tempReq!.id;

    // Open student gets the new required document; completed student does not
    const { data: openDocsAfter } = await emp1.client
      .from("student_documents")
      .select("document_type_id")
      .eq("student_id", openStu!.id);
    expect(openDocsAfter!.map((d) => d.document_type_id)).toContain(
      tempDocTypeId,
    );

    const { data: compDocsAfter } = await emp1.client
      .from("student_documents")
      .select("document_type_id")
      .eq("student_id", compStu!.id);
    expect(compDocsAfter!.map((d) => d.document_type_id)).not.toContain(
      tempDocTypeId,
    );

    // Removing the requirement marks it optional (is_required=false) on open student
    await adminUser.client
      .from("requirements")
      .delete()
      .eq("id", tempRequirementId);
    tempRequirementId = null;

    const { data: optionalDoc } = await emp1.client
      .from("student_documents")
      .select("is_required")
      .eq("student_id", openStu!.id)
      .eq("document_type_id", tempDocTypeId)
      .single();
    expect(optionalDoc!.is_required).toBe(false);

    // Rule 9: Changing compStu from Licence -> Master keeps existing validated docs & adds licence_diploma (reopening file)
    const { error: levelChangeErr } = await adminUser.client
      .from("students")
      .update({ level_id: masterId })
      .eq("id", compStu!.id);
    expect(levelChangeErr).toBeNull();

    const { data: compAfterRebuild } = await adminUser.client
      .from("students")
      .select("status")
      .eq("id", compStu!.id)
      .single();
    expect(compAfterRebuild!.status).toBe("open");

    const { data: rebuiltDocs } = await adminUser.client
      .from("student_documents")
      .select("status, document_types(code)")
      .eq("student_id", compStu!.id);
    const bacDoc = rebuiltDocs?.find(
      (d) =>
        (d.document_types as unknown as { code: string } | null)?.code ===
        "baccalaureate",
    );
    const masterDipDoc = rebuiltDocs?.find(
      (d) =>
        (d.document_types as unknown as { code: string } | null)?.code ===
        "licence_diploma",
    );
    expect(bacDoc?.status).toBe("validated");
    expect(masterDipDoc?.status).toBe("missing");
  }, 30000);

  it("enforces Storage student-files path policies and logs non-sensitive activity for admin", async () => {
    const { data: student } = await emp1.client
      .from("students")
      .insert({
        first_name: "Storage",
        last_name: "Tester",
        passport_number: "SECRET_PASSPORT_123",
        country_id: franceId,
        level_id: licenceId,
        created_by: emp1.id,
        assigned_to: emp1.id,
      })
      .select("id")
      .single();
    createdStudentIds.push(student!.id);

    const { data: docs } = await emp1.client
      .from("student_documents")
      .select("id")
      .eq("student_id", student!.id)
      .limit(1);
    const docId = docs![0].id;

    const validPath = `${student!.id}/${docId}/${crypto.randomUUID()}.pdf`;
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-

    // Employee 2 cannot upload to Employee 1's student
    const { error: emp2UploadErr } = await emp2.client.storage
      .from("student-files")
      .upload(validPath, pdfBytes, { contentType: "application/pdf" });
    expect(emp2UploadErr).not.toBeNull();

    // Employee 1 cannot upload an invalid path
    const { error: badPathErr } = await emp1.client.storage
      .from("student-files")
      .upload(`${student!.id}/bad.pdf`, pdfBytes, {
        contentType: "application/pdf",
      });
    expect(badPathErr).not.toBeNull();

    // Employee 1 CAN upload valid path + PDF
    const { error: uploadErr } = await emp1.client.storage
      .from("student-files")
      .upload(validPath, pdfBytes, { contentType: "application/pdf" });
    expect(uploadErr).toBeNull();
    createdStoragePaths.push(validPath);

    // Admin can read activity_log and verify no sensitive passport_number was logged
    const { data: logs, error: logErr } = await adminUser.client
      .from("activity_log")
      .select("action, entity, details")
      .eq("entity_id", student!.id);
    expect(logErr).toBeNull();
    expect(logs!.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toContain("SECRET_PASSPORT_123");
  }, 30000);

  it("protects must_change_password and enforces log_activity() allow-list", async () => {
    // Non-admin cannot update must_change_password directly
    const { error: directPwdFlagErr } = await emp1.client
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", emp1.id);
    expect(directPwdFlagErr).not.toBeNull();

    // Direct RPC call by authenticated user must fail (revoked from authenticated and anon)
    const { error: directRpcErr } = await emp1.client.rpc(
      "complete_password_change",
      { target_user_id: emp1.id },
    );
    expect(directRpcErr).not.toBeNull();

    const { data: profStillPending } = await emp1.client
      .from("profiles")
      .select("must_change_password")
      .eq("id", emp1.id)
      .single();
    expect(profStillPending!.must_change_password).toBe(true);

    // Server-only admin call clears must_change_password after password update
    const { error: completeErr } = await adminService.rpc(
      "complete_password_change",
      { target_user_id: emp1.id },
    );
    expect(completeErr).toBeNull();

    const { data: profAfter } = await emp1.client
      .from("profiles")
      .select("must_change_password")
      .eq("id", emp1.id)
      .single();
    expect(profAfter!.must_change_password).toBe(false);

    // Direct INSERT into activity_log is denied for authenticated users
    const { error: directInsertErr } = await emp1.client
      .from("activity_log")
      .insert({
        actor_id: emp1.id,
        action: "file_download",
        entity: "document_files",
      });
    expect(directInsertErr).not.toBeNull();

    // Disallowed action in log_activity() is rejected
    const { error: badActionErr } = await emp1.client.rpc("log_activity", {
      p_action: "arbitrary_fake_action",
      p_entity: "students",
    });
    expect(badActionErr).not.toBeNull();

    // Allow-listed action succeeds and records auth.uid() as actor_id
    const { error: goodLogErr } = await emp1.client.rpc("log_activity", {
      p_action: "file_download",
      p_entity: "document_files",
      p_details: { kind: "original" },
    });
    expect(goodLogErr).toBeNull();

    const { data: dlLogs } = await adminUser.client
      .from("activity_log")
      .select("actor_id, action, entity")
      .eq("actor_id", emp1.id)
      .eq("action", "file_download");
    expect(dlLogs!.length).toBeGreaterThanOrEqual(1);
  }, 30000);

  it("enforces append-only activity_log and records student_id, changes, and masked passport_number", async () => {
    const { data: student, error: createErr } = await emp1.client
      .from("students")
      .insert({
        first_name: "Audit",
        last_name: "Student",
        passport_number: "SECRET_OLD_9911",
        country_id: franceId,
        level_id: licenceId,
        created_by: emp1.id,
        assigned_to: emp1.id,
      })
      .select("id")
      .single();
    expect(createErr).toBeNull();
    createdStudentIds.push(student!.id);

    // Update student fields including passport_number
    const { error: updateErr } = await emp1.client
      .from("students")
      .update({
        first_name: "AuditUpdated",
        passport_number: "SECRET_NEW_7788",
      })
      .eq("id", student!.id);
    expect(updateErr).toBeNull();

    // Verify activity_log captured student_id, before/after diff, and masked passport_number
    const { data: studentLogs, error: logReadErr } = await adminUser.client
      .from("activity_log")
      .select("id, action, student_id, changes, details")
      .eq("actor_id", emp1.id)
      .eq("student_id", student!.id)
      .eq("action", "student_updated");
    expect(logReadErr).toBeNull();
    expect(studentLogs!.length).toBeGreaterThanOrEqual(1);

    const latest = studentLogs![0];
    expect(latest.student_id).toBe(student!.id);
    const changes = latest.changes as Record<
      string,
      { before: unknown; after: unknown }
    >;
    expect(changes.first_name).toEqual({
      before: "Audit",
      after: "AuditUpdated",
    });
    expect(changes.passport_number).toEqual({
      before: "••••11",
      after: "••••88",
    });
    expect(JSON.stringify(studentLogs)).not.toContain("SECRET_OLD_9911");
    expect(JSON.stringify(studentLogs)).not.toContain("SECRET_NEW_7788");

    // Sign-in / sign-out / password_reset actions are allowed in log_activity()
    const { error: signInLogErr } = await emp1.client.rpc("log_activity", {
      p_action: "sign_in",
      p_entity: "profiles",
      p_entity_id: emp1.id,
    });
    expect(signInLogErr).toBeNull();

    const { error: signOutLogErr } = await emp1.client.rpc("log_activity", {
      p_action: "sign_out",
      p_entity: "profiles",
      p_entity_id: emp1.id,
    });
    expect(signOutLogErr).toBeNull();

    // Append-only enforcement: neither authenticated admin nor service_role can update or delete logs
    const { error: adminClientUpdateErr } = await adminUser.client
      .from("activity_log")
      .update({ action: "tampered" })
      .eq("id", latest.id);
    expect(adminClientUpdateErr).not.toBeNull();

    const { error: adminClientDeleteErr } = await adminUser.client
      .from("activity_log")
      .delete()
      .eq("id", latest.id);
    expect(adminClientDeleteErr).not.toBeNull();

    const { error: serviceUpdateErr } = await adminService
      .from("activity_log")
      .update({ action: "tampered" })
      .eq("id", latest.id);
    expect(serviceUpdateErr).not.toBeNull();

    const { error: serviceDeleteErr } = await adminService
      .from("activity_log")
      .delete()
      .eq("id", latest.id);
    expect(serviceDeleteErr).not.toBeNull();
  }, 30000);
});
