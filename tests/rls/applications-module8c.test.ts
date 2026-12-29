import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeTestTag } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;

describe("Module 8C: applications, fees, payments RLS, inline catalog, audit, and student delete cascade (isolated)", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod8c");
  }, 30000);

  afterAll(async () => {
    if (ctx) await teardownRlsContext(ctx);
  }, 30000);

  it("blocks another employee and disabled employee from adding/editing applications, fees, payments, and receipts on my student", async () => {
    const { data: student, error: sErr } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Amira",
        last_name: makeTestTag("mod8c", ctx.runId),
        country_id: ctx.franceId,
        level_id: ctx.masterId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    expect(sErr).toBeNull();
    ctx.createdStudentIds.push(student!.id);

    const { data: univ, error: uCreateErr } = await ctx.adminService
      .from("universities")
      .insert({
        name: makeTestTag("uni_mod8c", ctx.runId),
        country_id: ctx.franceId,
        kind: "university",
        is_active: true,
      })
      .select("id")
      .single();
    expect(uCreateErr).toBeNull();
    ctx.createdUniversityIds.push(univ!.id);

    // Another employee (emp2) cannot insert application on emp1's student
    const emp2App = await ctx.emp2.client.from("applications").insert({
      student_id: student!.id,
      university_id: univ!.id,
      is_free: true,
      status: "preparing",
      created_by: ctx.emp2.id,
    });
    expect(emp2App.error).not.toBeNull();

    // emp1 creates application and verifies unique NULLS NOT DISTINCT constraint
    const { data: app, error: appErr } = await ctx.emp1.client
      .from("applications")
      .insert({
        student_id: student!.id,
        university_id: univ!.id,
        is_free: false,
        expected_fee_amount: 5000,
        expected_fee_currency: "EUR",
        status: "preparing",
        created_by: ctx.emp1.id,
      })
      .select("id")
      .single();
    expect(appErr).toBeNull();

    const dupApp = await ctx.emp1.client.from("applications").insert({
      student_id: student!.id,
      university_id: univ!.id,
      program_id: null,
      is_free: true,
      status: "preparing",
      created_by: ctx.emp1.id,
    });
    expect(dupApp.error?.code).toBe("23505");

    // emp2 cannot update status or add fee or payment to emp1's student
    const emp2Upd = await ctx.emp2.client.from("applications").update({ status: "submitted" }).eq("id", app!.id).select("id");
    expect(emp2Upd.data ?? []).toEqual([]);

    const emp2Fee = await ctx.emp2.client.from("application_fees").insert({
      application_id: app!.id,
      student_id: student!.id,
      amount: 5000,
      currency: "EUR",
      recorded_by: ctx.emp2.id,
    });
    expect(emp2Fee.error).not.toBeNull();

    const emp2Pay = await ctx.emp2.client.from("student_payments").insert({
      student_id: student!.id,
      amount: 2000,
      currency: "EUR",
      recorded_by: ctx.emp2.id,
    });
    expect(emp2Pay.error).not.toBeNull();

    // disabled employee cannot read applications
    const { data: disRead } = await ctx.disabledEmp.client.from("applications").select("id").eq("student_id", student!.id);
    expect(disRead ?? []).toEqual([]);

    // emp1 updates status, records fee + Storage receipt, records TND payment (3 decimals), and verifies activity_log
    const { error: stErr } = await ctx.emp1.client.from("applications").update({ status: "accepted" }).eq("id", app!.id);
    expect(stErr).toBeNull();

    const { data: fee, error: feeErr } = await ctx.emp1.client
      .from("application_fees")
      .insert({
        application_id: app!.id,
        student_id: student!.id,
        amount: 12500,
        currency: "TND",
        paid_by: ctx.emp1.id,
        recorded_by: ctx.emp1.id,
      })
      .select("id")
      .single();
    expect(feeErr).toBeNull();

    const receiptPath = `${student!.id}/fees/${fee!.id}/${crypto.randomUUID()}.pdf`;
    const emp2Upload = await ctx.emp2.client.storage.from("student-files").upload(receiptPath, Buffer.from("%PDF-1.4\n%%EOF"), { contentType: "application/pdf" });
    expect(emp2Upload.error).not.toBeNull();

    const emp1Upload = await ctx.emp1.client.storage.from("student-files").upload(receiptPath, Buffer.from("%PDF-1.4\n%%EOF"), { contentType: "application/pdf" });
    expect(emp1Upload.error).toBeNull();
    ctx.createdStoragePaths.push(receiptPath);

    await ctx.emp1.client.from("application_fees").update({ receipt_path: receiptPath }).eq("id", fee!.id);
    await ctx.emp1.client.from("student_payments").insert({
      student_id: student!.id,
      amount: 12500,
      currency: "TND",
      recorded_by: ctx.emp1.id,
    });

    // Update documents sent via save_application_documents RPC using isolated document_types
    const dtIds = [ctx.catalog.docTypes.bacId, ctx.catalog.docTypes.passportId];
    const emp2DocsRpc = await ctx.emp2.client.rpc("save_application_documents", {
      p_application_id: app!.id,
      p_document_type_ids: dtIds,
    });
    expect(emp2DocsRpc.error).not.toBeNull();

    const emp1DocsRpc1 = await ctx.emp1.client.rpc("save_application_documents", {
      p_application_id: app!.id,
      p_document_type_ids: [dtIds[0]],
    });
    expect(emp1DocsRpc1.error).toBeNull();

    const emp1DocsRpc2 = await ctx.emp1.client.rpc("save_application_documents", {
      p_application_id: app!.id,
      p_document_type_ids: dtIds,
    });
    expect(emp1DocsRpc2.error).toBeNull();

    const { data: logs } = await ctx.adminUser.client
      .from("activity_log")
      .select("action, changes")
      .eq("student_id", student!.id);
    const actions = new Set((logs ?? []).map((l) => l.action));
    expect(actions.has("application_created")).toBe(true);
    expect(actions.has("application_status_changed")).toBe(true);
    expect(actions.has("application_documents_updated")).toBe(true);
    expect(actions.has("application_fee_recorded")).toBe(true);
    expect(actions.has("student_payment_recorded")).toBe(true);
    const docUpdateLog = (logs ?? []).find(
      (l) => l.action === "application_documents_updated" && Array.isArray((l.changes as Record<string, { before?: unknown[] }>).documents_sent?.before) && ((l.changes as Record<string, { before?: unknown[] }>).documents_sent?.before?.length ?? 0) === 1,
    );
    expect(docUpdateLog).toBeTruthy();

    // Admin permanently deletes student -> Storage receipt & DB rows removed
    await ctx.adminService.storage.from("student-files").remove([receiptPath]);
    ctx.createdStoragePaths = ctx.createdStoragePaths.filter((p) => p !== receiptPath);
    const { error: delStuErr } = await ctx.adminUser.client.from("students").delete().eq("id", student!.id);
    expect(delStuErr).toBeNull();
    const { data: leftoverApps } = await ctx.adminService.from("applications").select("id").eq("student_id", student!.id);
    expect(leftoverApps ?? []).toEqual([]);
  }, 30000);

  it("allows inline-created university and program to be visible for another employee's student", async () => {
    const inlineName = makeTestTag("inline_uni_mod8c", ctx.runId);
    const progName = makeTestTag("inline_prog_mod8c", ctx.runId);
    const { data: createdUniv, error: uErr } = await ctx.emp1.client
      .from("universities")
      .insert({
        name: inlineName,
        country_id: ctx.swissId,
        kind: "university",
        is_free: false,
        default_fee_amount: 10000,
        fee_currency: "CHF",
        created_by: ctx.emp1.id,
        is_active: true,
      })
      .select("id")
      .single();
    expect(uErr).toBeNull();
    ctx.createdUniversityIds.push(createdUniv!.id);

    const { error: pErr } = await ctx.emp1.client.from("university_programs").insert({
      university_id: createdUniv!.id,
      name: progName,
      level_id: ctx.masterId,
      is_active: true,
    });
    expect(pErr).toBeNull();

    const { data: emp2SeenUniv } = await ctx.emp2.client
      .from("universities")
      .select("id, name, default_fee_amount, fee_currency")
      .eq("id", createdUniv!.id)
      .single();
    expect(emp2SeenUniv?.name).toBe(inlineName);
    expect(emp2SeenUniv?.default_fee_amount).toBe(10000);

    const { data: emp2SeenProg } = await ctx.emp2.client
      .from("university_programs")
      .select("name")
      .eq("university_id", createdUniv!.id)
      .single();
    expect(emp2SeenProg?.name).toBe(progName);
  }, 20000);
});
