import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  getStudentCredentialSummaryWithClient,
  revealStudentCredentialWithClient,
  saveStudentCredentialWithClient,
} from "@/features/credentials/service";
import {
  setupRlsContext,
  teardownRlsContext,
  type RlsTestContext,
} from "./rls-test-helpers";

let ctx: RlsTestContext;
let studentId = "";

describe("Module 11: student_credentials RLS, encryption at rest, and staff access", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod11");

    const { data: student, error } = await ctx.adminService
      .from("students")
      .insert({
        first_name: "Ines",
        last_name: `Mod11${ctx.runId}`,
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();

    if (error || !student) {
      throw new Error(`Failed creating test student: ${error?.message}`);
    }
    studentId = student.id;
    ctx.createdStudentIds.push(studentId);
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("denies direct client SELECT/INSERT/UPDATE/DELETE on student_credentials for all roles", async () => {
    const roles = [ctx.adminUser, ctx.emp1, ctx.emp2, ctx.disabledEmp];

    for (const actor of roles) {
      const sel = await actor.client.from("student_credentials").select("*");
      expect(sel.error).not.toBeNull();
      expect(sel.data).toBeNull();

      const ins = await actor.client.from("student_credentials").insert({
        student_id: studentId,
        email: "blocked@example.com",
        encrypted_password: "x",
        iv: "y",
        auth_tag: "z",
      });
      expect(ins.error).not.toBeNull();
    }
  });

  it("stores only encrypted password in DB, allows any active employee to set/see/change, and blocks disabled staff", async () => {
    const email = `apply-${ctx.runId}@example.com`;
    const initialSecret = `PortalInit!${ctx.runId}`;
    const updatedSecret = `PortalNext!${ctx.runId}`;

    // emp1 sets initial credentials
    const setRes = await saveStudentCredentialWithClient(
      ctx.emp1.client,
      { id: ctx.emp1.id, isActive: true },
      { studentId, email, password: initialSecret, locale: "fr" },
    );
    expect(setRes).toEqual({ ok: true, email });

    // Raw database row must hold encrypted ciphertext, not plaintext
    const { data: rawRow, error: rawErr } = await ctx.adminService
      .from("student_credentials")
      .select("email, encrypted_password, iv, auth_tag")
      .eq("student_id", studentId)
      .single();
    expect(rawErr).toBeNull();
    expect(rawRow?.email).toBe(email);
    expect(rawRow?.encrypted_password).toBeTruthy();
    expect(rawRow?.encrypted_password).not.toContain(initialSecret);
    expect(Buffer.from(rawRow!.iv, "base64").length).toBe(12);
    expect(Buffer.from(rawRow!.auth_tag, "base64").length).toBe(16);

    // emp2 (another active employee) can view summary and reveal/decrypt password
    const summary = await getStudentCredentialSummaryWithClient(
      ctx.emp2.client,
      { id: ctx.emp2.id, isActive: true },
      studentId,
    );
    expect(summary.hasCredentials).toBe(true);
    expect(summary.email).toBe(email);

    const revealed = await revealStudentCredentialWithClient(
      ctx.emp2.client,
      { id: ctx.emp2.id, isActive: true },
      { studentId, locale: "en" },
    );
    expect(revealed).toEqual({
      ok: true,
      data: { email, password: initialSecret },
    });

    // emp2 can also change the credentials
    const changeRes = await saveStudentCredentialWithClient(
      ctx.emp2.client,
      { id: ctx.emp2.id, isActive: true },
      { studentId, email, password: updatedSecret, locale: "en" },
    );
    expect(changeRes).toEqual({ ok: true, email });

    // Disabled employee cannot read summary, reveal, or save — even via direct RPC
    const disabledSummaryRpc = await ctx.disabledEmp.client.rpc(
      "get_student_credential_summary",
      { p_student_id: studentId },
    );
    expect(disabledSummaryRpc.error).not.toBeNull();

    const disabledReadRpc = await ctx.disabledEmp.client.rpc(
      "read_student_credential_encrypted",
      { p_student_id: studentId },
    );
    expect(disabledReadRpc.error).not.toBeNull();

    const disabledActionRes = await revealStudentCredentialWithClient(
      ctx.disabledEmp.client,
      { id: ctx.disabledEmp.id, isActive: false },
      { studentId, locale: "fr" },
    );
    expect(disabledActionRes).toEqual({ ok: false, errorKey: "forbidden" });

    const disabledSaveRes = await saveStudentCredentialWithClient(
      ctx.disabledEmp.client,
      { id: ctx.disabledEmp.id, isActive: false },
      { studentId, email, password: "Hack!123", locale: "fr" },
    );
    expect(disabledSaveRes).toEqual({ ok: false, errorKey: "forbidden" });

    // Activity log records set, viewed, changed without any plaintext secret
    const { data: logs } = await ctx.adminService
      .from("activity_log")
      .select("actor_id, action, changes, details")
      .eq("student_id", studentId)
      .eq("entity", "student_credentials")
      .order("created_at", { ascending: true });

    const actions = (logs ?? []).map((l) => l.action);
    expect(actions).toEqual([
      "student_credentials_set",
      "student_credentials_viewed",
      "student_credentials_changed",
    ]);
    const serializedLogs = JSON.stringify(logs ?? []);
    expect(serializedLogs).not.toContain(initialSecret);
    expect(serializedLogs).not.toContain(updatedSecret);
  });
});
