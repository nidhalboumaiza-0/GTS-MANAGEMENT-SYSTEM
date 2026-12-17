import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  setupRlsContext,
  teardownRlsContext,
  type RlsTestContext,
} from "./rls-test-helpers";

describe("Storage policies, password change guard, and append-only audit trail", () => {
  let ctx: RlsTestContext;

  beforeAll(async () => {
    ctx = await setupRlsContext("audit");
  }, 60000);

  afterAll(async () => {
    await teardownRlsContext(ctx);
  }, 60000);

  it("enforces Storage student-files path policies and logs non-sensitive activity", async () => {
    const { data: student } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Storage",
        last_name: "Tester",
        passport_number: "SECRET_PASSPORT_123",
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    ctx.createdStudentIds.push(student!.id);

    const { data: docs } = await ctx.emp1.client
      .from("student_documents")
      .select("id")
      .eq("student_id", student!.id)
      .limit(1);
    const validPath = `${student!.id}/${docs![0].id}/${crypto.randomUUID()}.pdf`;
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

    const { error: emp2UploadErr } = await ctx.emp2.client.storage
      .from("student-files")
      .upload(validPath, pdfBytes, { contentType: "application/pdf" });
    expect(emp2UploadErr).not.toBeNull();

    const { error: badPathErr } = await ctx.emp1.client.storage
      .from("student-files")
      .upload(`${student!.id}/bad.pdf`, pdfBytes, {
        contentType: "application/pdf",
      });
    expect(badPathErr).not.toBeNull();

    const { error: uploadErr } = await ctx.emp1.client.storage
      .from("student-files")
      .upload(validPath, pdfBytes, { contentType: "application/pdf" });
    expect(uploadErr).toBeNull();
    ctx.createdStoragePaths.push(validPath);

    const { data: logs, error: logErr } = await ctx.adminUser.client
      .from("activity_log")
      .select("action, entity, details")
      .eq("entity_id", student!.id);
    expect(logErr).toBeNull();
    expect(logs!.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toContain("SECRET_PASSPORT_123");
  }, 30000);

  it("protects must_change_password and enforces log_activity() allow-list", async () => {
    const { error: directFlagErr } = await ctx.emp1.client
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", ctx.emp1.id);
    expect(directFlagErr).not.toBeNull();

    const { error: directRpcErr } = await ctx.emp1.client.rpc(
      "complete_password_change",
      { target_user_id: ctx.emp1.id },
    );
    expect(directRpcErr).not.toBeNull();

    const { data: profStill } = await ctx.emp1.client
      .from("profiles")
      .select("must_change_password")
      .eq("id", ctx.emp1.id)
      .single();
    expect(profStill!.must_change_password).toBe(true);

    const { error: completeErr } = await ctx.adminService.rpc(
      "complete_password_change",
      { target_user_id: ctx.emp1.id },
    );
    expect(completeErr).toBeNull();

    const { data: profAfter } = await ctx.emp1.client
      .from("profiles")
      .select("must_change_password")
      .eq("id", ctx.emp1.id)
      .single();
    expect(profAfter!.must_change_password).toBe(false);

    const { error: directInsertErr } = await ctx.emp1.client
      .from("activity_log")
      .insert({
        actor_id: ctx.emp1.id,
        action: "file_download",
        entity: "document_files",
      });
    expect(directInsertErr).not.toBeNull();

    const { error: badActionErr } = await ctx.emp1.client.rpc("log_activity", {
      p_action: "arbitrary_fake_action",
      p_entity: "students",
    });
    expect(badActionErr).not.toBeNull();

    const { error: goodLogErr } = await ctx.emp1.client.rpc("log_activity", {
      p_action: "file_download",
      p_entity: "document_files",
      p_details: { kind: "original" },
    });
    expect(goodLogErr).toBeNull();
  }, 30000);

  it("enforces append-only activity_log and records student_id, changes, and masked passport_number", async () => {
    const { data: student, error: createErr } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Audit",
        last_name: "Student",
        passport_number: "SECRET_OLD_9911",
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    expect(createErr).toBeNull();
    ctx.createdStudentIds.push(student!.id);

    const { error: updateErr } = await ctx.emp1.client
      .from("students")
      .update({
        first_name: "AuditUpdated",
        passport_number: "SECRET_NEW_7788",
      })
      .eq("id", student!.id);
    expect(updateErr).toBeNull();

    const { data: logs } = await ctx.adminUser.client
      .from("activity_log")
      .select("id, action, student_id, changes, details")
      .eq("actor_id", ctx.emp1.id)
      .eq("student_id", student!.id)
      .eq("action", "student_updated");
    expect(logs!.length).toBeGreaterThanOrEqual(1);

    const latest = logs![0];
    const changes = latest.changes as Record<string, { before: unknown; after: unknown }>;
    expect(changes.first_name).toEqual({ before: "Audit", after: "AuditUpdated" });
    expect(changes.passport_number).toEqual({ before: "••••11", after: "••••88" });
    expect(JSON.stringify(logs)).not.toContain("SECRET_OLD_9911");
    expect(JSON.stringify(logs)).not.toContain("SECRET_NEW_7788");

    const { error: signInErr } = await ctx.emp1.client.rpc("log_activity", {
      p_action: "sign_in",
      p_entity: "profiles",
      p_entity_id: ctx.emp1.id,
    });
    const { error: signOutErr } = await ctx.emp1.client.rpc("log_activity", {
      p_action: "sign_out",
      p_entity: "profiles",
      p_entity_id: ctx.emp1.id,
    });
    expect(signInErr).toBeNull();
    expect(signOutErr).toBeNull();

    const [u1, d1, u2, d2] = await Promise.all([
      ctx.adminUser.client.from("activity_log").update({ action: "x" }).eq("id", latest.id),
      ctx.adminUser.client.from("activity_log").delete().eq("id", latest.id),
      ctx.adminService.from("activity_log").update({ action: "x" }).eq("id", latest.id),
      ctx.adminService.from("activity_log").delete().eq("id", latest.id),
    ]);
    expect(u1.error).not.toBeNull();
    expect(d1.error).not.toBeNull();
    expect(u2.error).not.toBeNull();
    expect(d2.error).not.toBeNull();
  }, 30000);
});
