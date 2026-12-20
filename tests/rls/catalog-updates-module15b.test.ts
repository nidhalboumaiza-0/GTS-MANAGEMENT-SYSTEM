import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { processCatalogFromEmailClassification } from "@/features/emails/ai/catalog-updates";
import type { EmailClassificationOutput } from "@/features/emails/ai/schemas";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

let ctx: RlsTestContext;
const createdUniIds: string[] = [];
const createdEmailIds: string[] = [];
const createdSuggestionIds: string[] = [];

describe("Module 15B: live RLS on university_contacts & catalog_suggestions, AI auto contact/undo & fee suggestions", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod15b");
  }, 60_000);

  afterAll(async () => {
    if (createdSuggestionIds.length > 0) await ctx.adminService.from("catalog_suggestions").delete().in("id", createdSuggestionIds);
    if (createdEmailIds.length > 0) {
      await ctx.adminService.from("email_ai_changes").delete().in("email_id", createdEmailIds);
      await ctx.adminService.from("emails").delete().in("id", createdEmailIds);
    }
    if (createdUniIds.length > 0) {
      await ctx.adminService.from("university_contacts").delete().in("university_id", createdUniIds);
      await ctx.adminService.from("universities").delete().in("id", createdUniIds);
    }
    await teardownRlsContext(ctx);
  }, 30_000);

  it("enforces RLS, syncs AI contacts with Undo + domain check, and tracks suggestion conflict/dedupe/admin-accept", async () => {
    const runTag = Date.now();
    const { data: stu } = await ctx.adminService.from("students").insert({
      first_name: "Amel",
      last_name: `Mod15b_${runTag}`,
      country_id: ctx.franceId,
      level_id: ctx.masterId,
      created_by: ctx.emp1.id,
      assigned_to: ctx.emp1.id,
    }).select("id").single();
    ctx.createdStudentIds.push(stu!.id);

    const { data: uni } = await ctx.adminService.from("universities").insert({
      name: `Univ Mod15B ${runTag}`,
      country_id: ctx.franceId,
      email_domains: [`univ-mod15b-${runTag}.fr`],
      is_active: true,
    }).select("id").single();
    createdUniIds.push(uni!.id);

    const { data: prog } = await ctx.adminService.from("university_programs").insert({
      university_id: uni!.id,
      name: "Master Finance",
      is_free: false,
      fee_amount: null,
      fee_currency: null,
      is_active: true,
    }).select("id").single();

    const { data: app } = await ctx.adminService.from("applications").insert({
      student_id: stu!.id,
      university_id: uni!.id,
      program_id: prog!.id,
      status: "submitted",
      created_by: ctx.emp1.id,
    }).select("id").single();

    const { data: email1 } = await ctx.adminService.from("emails").insert({
      message_id: `<mod15b-c-${runTag}@example.com>`,
      student_id: stu!.id,
      application_id: app!.id,
      sender: `admissions@univ-mod15b-${runTag}.fr`,
      received_at: new Date().toISOString(),
      subject: "Admission contacts",
      body_text: "Contact admissions@...",
    }).select("id").single();
    createdEmailIds.push(email1!.id);

    const contactCls: EmailClassificationOutput = {
      type: "info",
      confidence: 0.92,
      hasDoubt: false,
      summary: "Contact d'admission confirmé",
      urgency: "normal",
      language: "fr",
      extracted: { universityName: `Univ Mod15B ${runTag}`, programName: "Master Finance", amountMinor: null, currency: null, deadline: null, documentsList: [], referenceNumber: null },
      proposedChanges: [],
      catalog: {
        senderOffice: "Admissions Office",
        contactPersonName: "Jean Dupont",
        contactRole: "Advisor",
        contactEmails: [`admissions@univ-mod15b-${runTag}.fr`],
        contactPhones: ["+33 1 22 33 44 55"],
        emailDomain: `univ-mod15b-${runTag}.fr`,
        applicationUrl: null,
        deadlines: [],
        feeAmountMinor: 15000,
        feeCurrency: "EUR",
        feeProgramName: "Master Finance",
        feeIsStudentSpecific: false,
        requiredDocuments: [],
        languageLevel: null,
        programs: [],
        visaRules: null,
      },
    };

    await processCatalogFromEmailClassification({
      admin: ctx.adminService,
      emailId: email1!.id,
      studentId: stu!.id,
      sender: `admissions@univ-mod15b-${runTag}.fr`,
      defaultApplicationId: app!.id,
      applications: [{ id: app!.id, universityId: uni!.id, universityName: `Univ Mod15B ${runTag}` }],
      classification: contactCls,
      modelUsed: "fake/haiku",
    });

    // Verify AI contact created, domain added, and fee went into catalog_suggestions
    const { data: contacts } = await ctx.emp1.client.from("university_contacts").select("id, email, created_by_ai").eq("university_id", uni!.id);
    expect(contacts).toHaveLength(1);
    expect(contacts![0].created_by_ai).toBe(true);

    const { data: uniRow } = await ctx.adminService.from("universities").select("email_domains").eq("id", uni!.id).single();
    expect(uniRow!.email_domains).toContain(`univ-mod15b-${runTag}.fr`);

    const { data: suggs } = await ctx.adminService.from("catalog_suggestions").select("id, status, times_seen").eq("entity_type", "program").eq("entity_id", prog!.id);
    expect(suggs).toHaveLength(1);
    expect(suggs![0].status).toBe("pending");
    createdSuggestionIds.push(suggs![0].id);

    // Live RLS checks: employee cannot insert created_by_ai contact or update suggestion
    const { error: empInsertErr } = await ctx.emp1.client.from("university_contacts").insert({
      university_id: uni!.id,
      email: "rogue@univ.fr",
      created_by_ai: true,
    });
    expect(empInsertErr).not.toBeNull();

    const { data: empUpdateRes } = await ctx.emp1.client
      .from("catalog_suggestions")
      .update({ status: "accepted" })
      .eq("id", suggs![0].id)
      .select("id");
    expect(empUpdateRes ?? []).toHaveLength(0);

    // Repeat same fee email -> times_seen = 2
    const { data: email2 } = await ctx.adminService.from("emails").insert({
      message_id: `<mod15b-c2-${runTag}@example.com>`,
      student_id: stu!.id,
      application_id: app!.id,
      sender: `admissions@univ-mod15b-${runTag}.fr`,
      received_at: new Date().toISOString(),
      subject: "Admission fees reminder",
      body_text: "Fee 150 EUR",
    }).select("id").single();
    createdEmailIds.push(email2!.id);

    await processCatalogFromEmailClassification({
      admin: ctx.adminService,
      emailId: email2!.id,
      studentId: stu!.id,
      sender: `admissions@univ-mod15b-${runTag}.fr`,
      defaultApplicationId: app!.id,
      applications: [{ id: app!.id, universityId: uni!.id, universityName: `Univ Mod15B ${runTag}` }],
      classification: contactCls,
      modelUsed: "fake/haiku",
    });

    const { data: suggAfter2 } = await ctx.adminService.from("catalog_suggestions").select("times_seen").eq("id", suggs![0].id).single();
    expect(suggAfter2!.times_seen).toBe(2);

    // Admin claims & accepts program fee -> updates program fee + conditional second claim returns 0
    const { data: claimed1 } = await ctx.adminUser.client
      .from("catalog_suggestions")
      .update({ status: "accepted", decided_by: ctx.adminUser.id, decided_at: new Date().toISOString() })
      .eq("id", suggs![0].id)
      .in("status", ["pending", "conflict"])
      .select("id");
    expect(claimed1).toHaveLength(1);

    const { data: claimed2 } = await ctx.adminUser.client
      .from("catalog_suggestions")
      .update({ status: "accepted" })
      .eq("id", suggs![0].id)
      .in("status", ["pending", "conflict"])
      .select("id");
    expect(claimed2 ?? []).toHaveLength(0);

    // Unknown sender domain never auto-adds domain or contact; both stay in catalog_suggestions
    const { data: emailNewDom } = await ctx.adminService.from("emails").insert({
      message_id: `<mod15b-cf-${runTag}@example.com>`,
      student_id: stu!.id,
      application_id: app!.id,
      sender: `info@campusfrance-${runTag}.org`,
      received_at: new Date().toISOString(),
      subject: "Campus France update",
      body_text: "Follow up on your dossier.",
    }).select("id").single();
    createdEmailIds.push(emailNewDom!.id);

    await processCatalogFromEmailClassification({
      admin: ctx.adminService,
      emailId: emailNewDom!.id,
      studentId: stu!.id,
      sender: `info@campusfrance-${runTag}.org`,
      defaultApplicationId: app!.id,
      applications: [{ id: app!.id, universityId: uni!.id, universityName: `Univ Mod15B ${runTag}` }],
      classification: { ...contactCls, catalog: { ...contactCls.catalog!, contactEmails: [], contactPhones: [], emailDomain: null, feeAmountMinor: null, feeCurrency: null } },
      modelUsed: "fake/haiku",
    });

    const { data: uniDomCheck } = await ctx.adminService.from("universities").select("email_domains").eq("id", uni!.id).single();
    expect(uniDomCheck!.email_domains).not.toContain(`campusfrance-${runTag}.org`);
    const { data: domSuggs } = await ctx.adminService
      .from("catalog_suggestions")
      .select("id, field, new_value")
      .eq("entity_type", "university")
      .eq("entity_id", uni!.id);
    for (const ds of domSuggs ?? []) createdSuggestionIds.push(ds.id);
    expect((domSuggs ?? []).some((s) => s.field === "email_domains" && s.new_value === `campusfrance-${runTag}.org`)).toBe(true);
    expect((domSuggs ?? []).some((s) => s.field === "contact")).toBe(true);

    // Undo AI contact
    const { data: aiChanges } = await ctx.adminService.from("email_ai_changes").select("id, entity").eq("email_id", email1!.id);
    for (const ch of aiChanges ?? []) {
      const { error: undoErr } = await ctx.emp1.client.rpc("undo_email_ai_change", { p_change_id: ch.id });
      expect(undoErr).toBeNull();
    }

    const { data: contactsAfterUndo } = await ctx.adminService.from("university_contacts").select("id").eq("university_id", uni!.id);
    expect(contactsAfterUndo ?? []).toHaveLength(0);
    const { data: uniAfterUndo } = await ctx.adminService.from("universities").select("email_domains").eq("id", uni!.id).single();
    expect(uniAfterUndo!.email_domains).toEqual([`univ-mod15b-${runTag}.fr`]);
  }, 45_000);
});
