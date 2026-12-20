import { MockLanguageModelV4 } from "ai/test";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { classifyPendingMatchedEmails } from "@/features/emails/ai/classify-job";
import { runRemindersAndDigestJob } from "@/features/emails/ai/reminders-job";
import { AI_MAX_ATTEMPTS } from "@/features/emails/ai/schemas";
import { createFakeLanguageModel } from "@/lib/ai";
import { getTunisMonthStartIso } from "@/lib/ai/usage";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
const createdStudentIds: string[] = [];
const createdUniIds: string[] = [];
const createdEmailIds: string[] = [];
let originalBudget: unknown = 25;

describe("Module 15: live RLS, AI classification job, Undo, tasks & notifications", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod15");
    const budgetRes = await ctx.adminService.from("app_settings").select("value").eq("key", "ai_monthly_budget_usd").maybeSingle();
    if (budgetRes.data) originalBudget = budgetRes.data.value;
  }, 60_000);

  afterAll(async () => {
    await ctx.adminService.from("app_settings").upsert({ key: "ai_monthly_budget_usd", value: originalBudget as number });
    await ctx.adminService.from("ai_usage").delete().in("feature", ["email_classify", "email_classify_escalated"]);
    if (createdEmailIds.length > 0) await ctx.adminService.from("emails").delete().in("id", createdEmailIds);
    if (createdStudentIds.length > 0) await ctx.adminService.from("students").delete().in("id", createdStudentIds);
    if (createdUniIds.length > 0) await ctx.adminService.from("universities").delete().in("id", createdUniIds);
    await teardownRlsContext(ctx);
  }, 30_000);

  it("enforces strict RLS on notifications, email_ai_changes undo, and student_tasks, and runs classifier + reminders idempotently", async () => {
    await ctx.adminService.from("app_settings").upsert({ key: "ai_monthly_budget_usd", value: 25 });
    const [{ data: country }, { data: level }] = await Promise.all([
      ctx.adminService.from("countries").select("id").eq("code", "fr").single(),
      ctx.adminService.from("levels").select("id").eq("code", "master").single(),
    ]);
    const { data: uni } = await ctx.adminService.from("universities").insert({ name: `Mod15 Univ ${Date.now()}`, country_id: country!.id, is_active: true }).select("id").single();
    createdUniIds.push(uni!.id);

    const { data: stu1 } = await ctx.adminService.from("students").insert({ first_name: "Lina", last_name: "Mod15", country_id: country!.id, level_id: level!.id, created_by: ctx.emp1.id, assigned_to: ctx.emp1.id }).select("id").single();
    createdStudentIds.push(stu1!.id);

    const { data: app1 } = await ctx.adminService.from("applications").insert({ student_id: stu1!.id, university_id: uni!.id, status: "submitted", created_by: ctx.emp1.id }).select("id").single();
    const { data: email1 } = await ctx.adminService.from("emails").insert({
      message_id: `<mod15-accept-${Date.now()}@example.com>`,
      student_id: stu1!.id,
      application_id: app1!.id,
      matched_by: "application_email",
      sender: "admissions@univ-mod15.fr",
      subject: "Votre candidature est acceptée",
      body_text: "Félicitations Lina, vous êtes acceptée en Master.",
      received_at: new Date().toISOString(),
      is_restricted: false,
      ai_status: "pending",
    }).select("id").single();
    createdEmailIds.push(email1!.id);

    const fakeFastAccept = createFakeLanguageModel({
      modelId: "fake/claude-haiku-5-5",
      responses: [{
        type: "text",
        text: JSON.stringify({
          type: "acceptance",
          confidence: 0.96,
          hasDoubt: false,
          summary: "L'université a accepté la candidature de Lina.",
          urgency: "high",
          language: "fr",
          extracted: { universityName: "Mod15 Univ", programName: null, amountMinor: null, currency: null, deadline: null, documentsList: [], referenceNumber: null },
          proposedChanges: [{ kind: "application_status", applicationId: app1!.id, targetStatus: "accepted", title: null, dueDate: null, documentCodes: [], amountMinor: null, currency: null, note: null }],
        }),
      }],
    });

    const run1 = await classifyPendingMatchedEmails({ admin: ctx.adminService, emailIds: [email1!.id], fastModelOverride: fakeFastAccept });
    const { data: emailAfter } = await ctx.adminService.from("emails").select("ai_status, review_status, category, confidence, proposed_changes, last_error, ai_error").eq("id", email1!.id).single();
    expect({ run1, emailAfter }).toMatchObject({ run1: { failed: 0, pausedByBudget: false, notConfigured: false, autoApplied: 1 }, emailAfter: { ai_status: "done", review_status: "auto_applied" } });
    const run2 = await classifyPendingMatchedEmails({ admin: ctx.adminService, emailIds: [email1!.id], fastModelOverride: fakeFastAccept });
    expect(run2.processed).toBe(0);

    const { data: appAfter } = await ctx.adminService.from("applications").select("status").eq("id", app1!.id).single();
    expect(appAfter?.status).toBe("accepted");
    const { data: changeRows } = await ctx.adminService.from("email_ai_changes").select("id").eq("email_id", email1!.id).eq("entity", "applications");
    expect(changeRows?.length).toBe(1);
    const changeId = changeRows![0].id;

    const [{ data: nEmp1 }, { data: nEmp2 }, { data: nDis }] = await Promise.all([
      ctx.emp1.client.from("notifications").select("id").eq("email_id", email1!.id),
      ctx.emp2.client.from("notifications").select("id").eq("email_id", email1!.id),
      ctx.disabledEmp.client.from("notifications").select("id"),
    ]);
    expect(nEmp1?.length).toBe(1);
    expect(nEmp2?.length).toBe(0);
    expect(nDis?.length).toBe(0);

    const { error: spoofChangeErr } = await ctx.emp1.client.from("email_ai_changes").insert({ email_id: email1!.id, student_id: stu1!.id, entity: "applications", entity_id: app1!.id, field: "status", confidence: 0.99, model: "spoof", applied_by: "ai" });
    expect(spoofChangeErr).not.toBeNull();
    const { error: spoofTaskErr } = await ctx.emp1.client.from("student_tasks").insert({ student_id: stu1!.id, title: "Spoof AI task", created_by_ai: true, created_by: ctx.emp1.id });
    expect(spoofTaskErr).not.toBeNull();

    const { error: emp2UndoErr } = await ctx.emp2.client.rpc("undo_email_ai_change", { p_change_id: changeId });
    expect(emp2UndoErr).not.toBeNull();
    const { error: emp1UndoErr } = await ctx.emp1.client.rpc("undo_email_ai_change", { p_change_id: changeId });
    expect(emp1UndoErr).toBeNull();
    const { data: appReverted } = await ctx.adminService.from("applications").select("status").eq("id", app1!.id).single();
    expect(appReverted?.status).toBe("submitted");

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { data: dueTask } = await ctx.adminService.from("student_tasks").insert({ student_id: stu1!.id, title: "Envoyer passeport mod15", due_date: tomorrow, created_by_ai: true }).select("id").single();
    const rem1 = await runRemindersAndDigestJob({ admin: ctx.adminService, forceDigest: true });
    const rem2 = await runRemindersAndDigestJob({ admin: ctx.adminService, forceDigest: true });
    expect(rem1.reminders1d).toBeGreaterThanOrEqual(1);
    expect(rem2.reminders1d).toBe(0);
    expect(rem2.digestSent).toBe(0);
    await ctx.adminService.from("student_tasks").delete().eq("id", dueTask!.id);

    await ctx.adminService.from("app_settings").upsert({ key: "ai_monthly_budget_usd", value: 0 });
    const { data: pausedEmail } = await ctx.adminService.from("emails").insert({ message_id: `<mod15-paused-${Date.now()}@example.com>`, student_id: stu1!.id, sender: "office@univ.de", subject: "Queued while AI paused", body_text: "Test", received_at: new Date().toISOString(), is_restricted: false, ai_status: "pending" }).select("id").single();
    createdEmailIds.push(pausedEmail!.id);
    const pausedRun = await classifyPendingMatchedEmails({ admin: ctx.adminService, emailIds: [pausedEmail!.id], fastModelOverride: fakeFastAccept });
    expect(pausedRun.pausedByBudget).toBe(true);
    const { data: pausedRow } = await ctx.adminService.from("emails").select("review_status, last_error").eq("id", pausedEmail!.id).single();
    expect(pausedRow?.review_status).toBe("to_check");
    expect(pausedRow?.last_error).toBe("AI paused");

    // Human decision wins: staff dismisses paused email -> budget restored -> classifier ignores it
    await ctx.adminService.from("emails").update({ review_status: "ignored", ai_status: "skipped_human", dismiss_reason: "Doublon" }).eq("id", pausedEmail!.id);
    await ctx.adminService.from("app_settings").upsert({ key: "ai_monthly_budget_usd", value: 25 });
    const afterHumanDismiss = await classifyPendingMatchedEmails({ admin: ctx.adminService, emailIds: [pausedEmail!.id], fastModelOverride: fakeFastAccept });
    expect(afterHumanDismiss.processed).toBe(0);
    const { data: tasksAfterDismiss } = await ctx.adminService.from("student_tasks").select("id").eq("source_email_id", pausedEmail!.id);
    expect(tasksAfterDismiss?.length).toBe(0);

    // Retry cap in live DB: 3 crashes -> failed_final + 4th run ignores it
    const { data: crashEmail } = await ctx.adminService.from("emails").insert({ message_id: `<mod15-crash-${Date.now()}@example.com>`, student_id: stu1!.id, sender: "err@univ.de", subject: "Bad JSON", body_text: "bad", received_at: new Date().toISOString(), is_restricted: false, ai_status: "pending" }).select("id").single();
    createdEmailIds.push(crashEmail!.id);
    let liveCrashCalls = 0;
    const crashingModel = new MockLanguageModelV4({
      provider: "anthropic-fake",
      modelId: "fake/crash-live",
      doGenerate: async () => { liveCrashCalls += 1; throw new Error("Live crash test"); },
    });
    for (let i = 0; i < AI_MAX_ATTEMPTS + 1; i += 1) {
      await classifyPendingMatchedEmails({ admin: ctx.adminService, emailIds: [crashEmail!.id], fastModelOverride: crashingModel });
    }
    expect(liveCrashCalls).toBe(AI_MAX_ATTEMPTS);
    const { data: finalRow } = await ctx.adminService.from("emails").select("ai_status, ai_attempts, review_status").eq("id", crashEmail!.id).single();
    expect(finalRow).toMatchObject({ ai_status: "failed_final", ai_attempts: AI_MAX_ATTEMPTS, review_status: "to_check" });

    // Undo safety: if human manually changed status after AI update, undo raises 'Changed since AI update'
    const { data: manualChange } = await ctx.adminService.from("email_ai_changes").insert({ email_id: email1!.id, student_id: stu1!.id, entity: "applications", entity_id: app1!.id, field: "status", before_value: "preparing", after_value: "accepted", confidence: 0.96, model: "fake/claude-haiku-5-5", applied_by: "ai" }).select("id").single();
    const { error: staleUndoErr } = await ctx.emp1.client.rpc("undo_email_ai_change", { p_change_id: manualChange!.id });
    expect(staleUndoErr?.message).toContain("Changed since AI update");
    expect(getTunisMonthStartIso()).toMatch(/T/);
  }, 60_000);
});
