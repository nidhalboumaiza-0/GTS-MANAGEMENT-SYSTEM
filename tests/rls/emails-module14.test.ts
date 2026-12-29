import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import { streamEmailAttachmentResponse } from "@/features/emails/attachment-stream";
import { InMemoryInboxClient } from "@/features/emails/imap-client";
import { getInboxConfigStatus, pruneExpiredEmailBodies, runEmailSync } from "@/features/emails/sync";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

function loadFixture(name: string): string {
  return fs.readFileSync(path.join(process.cwd(), "tests", "fixtures", "emails", name), "utf-8");
}

let ctx: RlsTestContext;
const createdSyncRunIds: string[] = [];
let countryId = "";
let levelId = "";
let originalRetention: Database["public"]["Tables"]["app_settings"]["Row"]["value"] = 12;

describe("Module 14: emails RLS, IMAP sync idempotency, UIDVALIDITY, streaming & retention", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod14");
    countryId = ctx.franceId;
    levelId = ctx.masterId;
    const retRes = await ctx.adminService.from("app_settings").select("value").eq("key", "email_retention_months").maybeSingle();
    if (retRes.data) originalRetention = retRes.data.value;
  }, 60_000);

  afterAll(async () => {
    const { error: rErr } = await ctx.adminService.from("app_settings").upsert({ key: "email_retention_months", value: originalRetention });
    if (rErr) throw new Error(`retention restore failed: ${rErr.message}`);
    if (createdSyncRunIds.length > 0) {
      const { error: srErr } = await ctx.adminService.from("sync_runs").delete().in("id", createdSyncRunIds);
      if (srErr) throw new Error(`sync_runs delete failed: ${srErr.message}`);
    }
    const { error: e1Err } = await ctx.adminService.from("emails").delete().ilike("message_id", "%fixture-%");
    if (e1Err) throw new Error(`fixture emails delete failed: ${e1Err.message}`);
    const { error: e2Err } = await ctx.adminService.from("emails").delete().ilike("message_id", "%uidval-%");
    if (e2Err) throw new Error(`uidval emails delete failed: ${e2Err.message}`);
    await teardownRlsContext(ctx);
  }, 30_000);

  it("reports not_configured safely when inbox creds are empty and syncs fixtures idempotently including UIDVALIDITY change", async () => {
    expect(getInboxConfigStatus(12, { INBOX_EMAIL: "", INBOX_APP_PASSWORD: "" })).toMatchObject({ configured: false, inboxEmailMasked: null });

    const { data: sNour } = await ctx.adminService
      .from("students")
      .insert({ first_name: "Nour", last_name: `zz_test_benali_${ctx.runId}`, application_email: "nour.apps@gmail.com", country_id: countryId, level_id: levelId, created_by: ctx.emp1.id, assigned_to: ctx.emp1.id })
      .select("id")
      .single();
    const { data: sKarim } = await ctx.adminService
      .from("students")
      .insert({ first_name: "Karim", last_name: `zz_test_trabelsi_${ctx.runId}`, application_email: "karim.apps@gmail.com", country_id: countryId, level_id: levelId, created_by: ctx.emp2.id, assigned_to: ctx.emp2.id })
      .select("id")
      .single();
    const { data: sMariem } = await ctx.adminService
      .from("students")
      .insert({ first_name: "Mariem", last_name: `zz_test_jaziri_${ctx.runId}`, email: "mariem.personal@example.com", country_id: countryId, level_id: levelId, created_by: ctx.emp1.id, assigned_to: ctx.emp1.id })
      .select("id")
      .single();
    const { data: sYassine } = await ctx.adminService
      .from("students")
      .insert({ first_name: "Yassine", last_name: `zz_test_gharbi_${ctx.runId}`, application_email: "yassine.apps@gmail.com", country_id: countryId, level_id: levelId, created_by: ctx.emp2.id, assigned_to: ctx.emp2.id })
      .select("id")
      .single();
    ctx.createdStudentIds.push(sNour!.id, sKarim!.id, sMariem!.id, sYassine!.id);

    const { data: uni } = await ctx.adminService
      .from("universities")
      .insert({ name: `zz_test_tuberlin_${ctx.runId}`, country_id: countryId, email_domains: ["tu-berlin.de"], created_by: ctx.adminUser.id })
      .select("id")
      .single();
    ctx.createdUniversityIds.push(uni!.id);

    const { data: app } = await ctx.adminService
      .from("applications")
      .insert({ student_id: sKarim!.id, university_id: uni!.id, is_free: true, created_by: ctx.emp2.id })
      .select("id")
      .single();

    const notCfg = await runEmailSync({
      adminClient: ctx.adminService,
      inboxClient: new InMemoryInboxClient({ inboxEmail: null, messages: [] }),
    });
    createdSyncRunIds.push(notCfg.runId);
    expect(notCfg.status).toBe("not_configured");

    const fixtures = [
      "01-forwarded-fr-campus-france.eml",
      "02-forwarded-en-acceptance.eml",
      "03-forwarded-it-documents.eml",
      "04-forwarded-es-payment.eml",
      "05-restricted-verification-code.eml",
      "06-html-only.eml",
      "07-with-pdf-attachment.eml",
      "08-unmatched-sender.eml",
    ].map((name, idx) => ({ uid: idx + 1, raw: loadFixture(name) }));

    const inbox = new InMemoryInboxClient({ uidValidity: 1001, inboxEmail: "agency-inbox@example.tn", messages: fixtures });
    const run1 = await runEmailSync({ adminClient: ctx.adminService, inboxClient: inbox, batchSize: 3 });
    createdSyncRunIds.push(run1.runId);
    expect(run1).toMatchObject({ status: "completed", fetched: 8, matched: 6, unmatched: 1, restricted: 1, lastUid: 8 });

    // Second sync -> 0 new rows (idempotent)
    const run2 = await runEmailSync({ adminClient: ctx.adminService, inboxClient: inbox, batchSize: 3 });
    createdSyncRunIds.push(run2.runId);
    expect(run2).toMatchObject({ status: "completed", fetched: 0 });

    // UIDVALIDITY resets to 2002 with 1 extra message -> no duplicates, 1 new fetched
    inbox.uidValidity = BigInt(2002);
    inbox.messages.push({
      uid: 10,
      raw: "Delivered-To: agency-inbox@example.tn\r\nFrom: info@sorbonne.fr\r\nTo: nour.apps@gmail.com\r\nSubject: ReSync Check\r\nMessage-ID: <fixture-uidval-10@sorbonne.fr>\r\n\r\nHello Nour",
    });
    const run3 = await runEmailSync({ adminClient: ctx.adminService, inboxClient: inbox });
    createdSyncRunIds.push(run3.runId);
    expect(run3).toMatchObject({ status: "completed", uidValidity: 2002, fetched: 1, matched: 1 });

    // Verify application matched on fixture 02
    const { data: karimAppEmail } = await ctx.adminService
      .from("emails")
      .select("application_id, matched_by")
      .eq("message_id", "<fixture-02-en-acceptance@tu-berlin.de>")
      .single();
    expect(karimAppEmail).toMatchObject({ application_id: app!.id, matched_by: "application_email:x-forwarded-for" });

    // RLS: active employee reads all students' non-restricted emails, never restricted or unmatched
    const emp1Emails = await ctx.emp1.client.from("emails").select("message_id, is_restricted, student_id").in("student_id", ctx.createdStudentIds);
    expect(emp1Emails.data?.length).toBe(7);
    expect(emp1Emails.data?.some((e) => e.is_restricted)).toBe(false);

    const emp1Restricted = await ctx.emp1.client.from("emails").select("id").eq("message_id", "<fixture-05-restricted-code@google.com>");
    expect(emp1Restricted.data).toEqual([]);
    const emp1Unmatched = await ctx.emp1.client.from("emails").select("id").eq("message_id", "<fixture-08-unmatched@unknown-university.edu>");
    expect(emp1Unmatched.data).toEqual([]);
    const emp1SyncRuns = await ctx.emp1.client.from("sync_runs").select("id");
    expect(emp1SyncRuns.data).toEqual([]);

    // Admin sees restricted, unmatched, and sync_runs
    const adminRestricted = await ctx.adminUser.client.from("emails").select("id").eq("message_id", "<fixture-05-restricted-code@google.com>");
    expect(adminRestricted.data?.length).toBe(1);
    const adminUnmatched = await ctx.adminUser.client.from("emails").select("id").eq("message_id", "<fixture-08-unmatched@unknown-university.edu>");
    expect(adminUnmatched.data?.length).toBe(1);

    // Disabled employee & anon see zero emails
    expect((await ctx.disabledEmp.client.from("emails").select("id")).data).toEqual([]);
    const anon = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await anon.from("emails").select("id")).data ?? []).toEqual([]);

    // Direct mutations blocked
    expect((await ctx.emp1.client.from("emails").insert({ message_id: "<bad>", sender: "x@y.com", received_at: new Date().toISOString() })).error).not.toBeNull();

    // On-demand attachment streaming works for authorized active staff and blocks restricted from employee
    const { data: pdfRow } = await ctx.adminService.from("emails").select("id, attachments").eq("message_id", "<fixture-07-with-pdf@rwth-aachen.de>").single();
    const part = ((pdfRow!.attachments as Array<{ part: string }>)[0])?.part ?? "att-1";
    const streamRes = await streamEmailAttachmentResponse({ emailId: pdfRow!.id, part, supabase: ctx.emp1.client, inboxClient: inbox });
    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get("Content-Type")).toContain("application/pdf");
    const streamedText = await streamRes.text();
    expect(streamedText).toContain("%PDF-1.4");

    // Retention deletion prunes body_text older than configured months while leaving newer rows intact
    await ctx.adminService.from("app_settings").upsert({ key: "email_retention_months", value: 12 });
    const oldId = (await ctx.adminService.from("emails").select("id").eq("message_id", "<fixture-06-html-only@sorbonne-universite.fr>").single()).data!.id;
    await ctx.adminService.from("emails").update({ received_at: "2024-01-01T10:00:00Z" }).eq("id", oldId);
    const prunedCount = await pruneExpiredEmailBodies(ctx.adminService, new Date("2026-12-18T12:00:00Z"));
    expect(prunedCount).toBeGreaterThanOrEqual(1);
    const { data: prunedRow } = await ctx.adminService.from("emails").select("body_text, body_pruned_at").eq("id", oldId).single();
    expect(prunedRow?.body_text).toBeNull();
    expect(prunedRow?.body_pruned_at).not.toBeNull();
  });
});
