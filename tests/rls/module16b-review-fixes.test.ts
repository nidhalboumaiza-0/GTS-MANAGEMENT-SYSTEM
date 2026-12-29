import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4 } from "ai/test";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: () => Promise.resolve({ data: "usage-1", error: null }) }),
}));

import { buildStudentNotes } from "@/features/assistant/notes-builder";
import { agencyStatsTool } from "@/features/assistant/tools/stats-tools";
import { syncRefusalReasonToApplications } from "@/features/emails/ai/classify-persist";
import { matchPendingUnmatchedEmails } from "@/features/emails/ai/match-job";
import { pickAutoLinkCandidate, scoreStudentCandidates } from "@/features/emails/ai/match-scoring";
import type { Database } from "@/lib/supabase/database.types";
import { assertNoDbError, makeTestEmail, makeTestTag } from "../helpers/test-prefix";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";
import { createIsolatedCatalogFixture, type IsolatedCatalogFixture } from "./rls-catalog-fixture";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

function mockJsonModel(json: string, fail = false) {
  return new MockLanguageModelV4({
    provider: "anthropic-fake",
    modelId: "fake/part-a",
    doGenerate: async () => {
      if (fail) throw new Error("Forced AI failure");
      return {
        content: [{ type: "text", text: json }],
        finishReason: { unified: "stop", raw: "end_turn" },
        usage: { inputTokens: { total: 5, noCache: 5, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 5, text: 5, reasoning: 0 } },
        warnings: [],
      };
    },
  });
}

describe("Part A (Module 16B review fixes): matching, stats, notes failure safety, refusal sync", () => {
  const admin = createServiceClient();
  const runId = Date.now();
  const password = `Fix16b!${crypto.randomBytes(6).toString("hex")}`;
  const empEmail = makeTestEmail("fix16b", "emp", runId);
  const fieldCode = makeTestTag("field_fix16b", runId);
  const uniqueRef = `REF-CONFLICT-${runId}`;
  let empId: string | null = null;
  let catalog: IsolatedCatalogFixture | null = null;
  let fieldId: string | null = null;
  let uniId: string | null = null;
  const studentIds: string[] = [];
  const emailIds: string[] = [];
  const appIds: string[] = [];

  beforeAll(async () => {
    catalog = await createIsolatedCatalogFixture(admin, "fix16b", runId);
    const eu = await admin.auth.admin.createUser({ email: empEmail, password, email_confirm: true });
    empId = eu.data.user!.id;
    await admin.from("profiles").insert({ id: empId, full_name: makeTestTag("emp_fix16b", runId), role: "employee", is_active: true, must_change_password: false });
    const { data: fRow } = await admin.from("study_fields").insert({ code: fieldCode, name_fr: fieldCode, name_en: fieldCode, name_ar: fieldCode, is_active: true }).select("id").single();
    fieldId = fRow!.id;
    const { data: uRow } = await admin.from("universities").insert({ country_id: catalog.c1Id, name: makeTestTag("uni_fix16b", runId), is_active: true, is_free: true }).select("id").single();
    uniId = uRow!.id;

    // 0: Ahmed (owns uniqueRef), 1: Mariem, 2: Mohamed Amine Trabelsi (multi-word), 3: short name peer
    const { data: sRows } = await admin.from("students").insert([
      { first_name: "Ahmed", last_name: `Zxah${runId}`, country_id: catalog.c1Id, level_id: catalog.masId, desired_study_field_id: fieldId, created_by: empId, assigned_to: empId },
      { first_name: "Mariem", last_name: `Zxma${runId}`, country_id: catalog.c1Id, level_id: catalog.masId, desired_study_field_id: fieldId, created_by: empId, assigned_to: empId },
      { first_name: "Mohamed Amine", last_name: `Zxtr${runId}`, name_ar: `محمد أمين الطرابلسي${runId}`, country_id: catalog.c1Id, level_id: catalog.masId, desired_study_field_id: fieldId, created_by: empId, assigned_to: empId },
      { first_name: "Nour", last_name: `Ben Ali${runId}`, country_id: catalog.c1Id, level_id: catalog.masId, desired_study_field_id: fieldId, created_by: empId, assigned_to: empId },
    ]).select("id");
    for (const r of sRows ?? []) studentIds.push(r.id);

    const { data: eRef, error: eErr } = await admin.from("emails").insert([
      { message_id: `<${makeTestTag("f16b_ref", runId)}@example.com>`, student_id: studentIds[0], sender: "uni@example.org", subject: "Known ref", extracted: { referenceNumber: uniqueRef }, ai_status: "done", ai_match_status: "matched", is_restricted: false, received_at: new Date().toISOString() },
      { message_id: `<${makeTestTag("f16b_mw1", runId)}@example.com>`, student_id: null, sender: "uni@example.org", subject: "Multi word 1", body_text: `Student Mohamed Zxtr${runId}`, is_restricted: false, ai_status: "pending", ai_match_status: "pending", received_at: new Date().toISOString() },
      { message_id: `<${makeTestTag("f16b_mw2", runId)}@example.com>`, student_id: null, sender: "uni@example.org", subject: "Multi word 2", body_text: `Student Ben Ali${runId} Nour El Houda`, is_restricted: false, ai_status: "pending", ai_match_status: "pending", received_at: new Date().toISOString() },
    ]).select("id");
    if (eErr) throw new Error(`emails insert failed: ${eErr.message}`);
    for (const r of eRef ?? []) emailIds.push(r.id);

    // 1 accepted + 9 submitted (10 total, only 1 decided -> rate_too_small = true!)
    const { data: pRows } = await admin.from("university_programs").insert(
      Array.from({ length: 10 }, (_, i) => ({ university_id: uniId!, name: makeTestTag(`p16b_${i}`, runId), study_field_id: fieldId, level_id: catalog!.masId, is_free: true })),
    ).select("id");
    const { data: aRows } = await admin.from("applications").insert(
      (pRows ?? []).map((p, i) => ({ student_id: studentIds[0], university_id: uniId!, program_id: p.id, status: i === 0 ? "accepted" : "submitted", applied_on: "2029-05-10", is_free: true } as Database["public"]["Tables"]["applications"]["Insert"])),
    ).select("id");
    for (const r of aRows ?? []) appIds.push(r.id);
  });

  afterAll(async () => {
    if (emailIds.length) assertNoDbError("16b.emails", (await admin.from("emails").delete().in("id", emailIds)).error);
    if (appIds.length) assertNoDbError("16b.apps", (await admin.from("applications").delete().in("id", appIds)).error);
    if (uniId) assertNoDbError("16b.progs", (await admin.from("university_programs").delete().eq("university_id", uniId)).error);
    if (studentIds.length) {
      assertNoDbError("16b.notes", (await admin.from("student_notes").delete().in("student_id", studentIds)).error);
      assertNoDbError("16b.students", (await admin.from("students").delete().in("id", studentIds)).error);
    }
    if (uniId) assertNoDbError("16b.uni", (await admin.from("universities").delete().eq("id", uniId)).error);
    if (fieldId) assertNoDbError("16b.field", (await admin.from("study_fields").delete().eq("id", fieldId)).error);
    if (catalog) {
      assertNoDbError("16b.reqs", (await admin.from("requirements").delete().in("country_id", catalog.countryIds)).error);
      assertNoDbError("16b.dt", (await admin.from("document_types").delete().in("id", catalog.docTypeIds)).error);
      assertNoDbError("16b.lvl", (await admin.from("levels").delete().in("id", catalog.levelIds)).error);
      assertNoDbError("16b.cnt", (await admin.from("countries").delete().in("id", catalog.countryIds)).error);
    }
    if (empId) {
      assertNoDbError("16b.prof", (await admin.from("profiles").delete().eq("id", empId)).error);
      assertNoDbError("16b.auth", (await admin.auth.admin.deleteUser(empId)).error);
    }
  });

  it("A1: refuses auto-link when email name contradicts reference owner; still auto-links when no name", () => {
    const ahmed = { id: studentIds[0], firstName: "Ahmed", lastName: `Zxah${runId}`, nameAr: null, passportNumber: null };
    const mariem = { id: studentIds[1], firstName: "Mariem", lastName: `Zxma${runId}`, nameAr: null, passportNumber: null };
    const conflictExt = { fullNameLatin: `Mariem Zxma${runId}`, fullNameArabic: null, dateOfBirth: null, universityName: null, programName: null, passportNumber: null, referenceNumbers: [], appointmentNumber: null, nationality: null };
    const conflictCands = scoreStudentCandidates({ extracted: conflictExt, students: [ahmed, mariem], applications: [], knownReferenceMatches: [{ studentId: studentIds[0], applicationId: null }] });
    expect(conflictCands).toHaveLength(2);
    expect(pickAutoLinkCandidate(conflictCands)).toBeNull();

    const noNameExt = { ...conflictExt, fullNameLatin: null };
    const okCands = scoreStudentCandidates({ extracted: noNameExt, students: [ahmed, mariem], applications: [], knownReferenceMatches: [{ studentId: studentIds[0], applicationId: null }] });
    expect(pickAutoLinkCandidate(okCands)?.studentId).toBe(studentIds[0]);
  });

  it("A2: matchPendingUnmatchedEmails finds multi-word names in both directions without auto-linking", async () => {
    const m1 = mockJsonModel(JSON.stringify({ fullNameLatin: `Mohamed Zxtr${runId}`, fullNameArabic: null, dateOfBirth: null, universityName: null, programName: null }));
    const r1 = await matchPendingUnmatchedEmails({ admin, emailIds: [emailIds[1]], fastModelOverride: m1, skipClassify: true });
    expect(r1.autoLinked).toBe(0);
    const { data: e1 } = await admin.from("emails").select("ai_match_candidates").eq("id", emailIds[1]).single();
    expect(JSON.stringify(e1?.ai_match_candidates)).toContain(studentIds[2]);

    const m2 = mockJsonModel(JSON.stringify({ fullNameLatin: `Ben Ali${runId} Nour El Houda`, fullNameArabic: null, dateOfBirth: null, universityName: null, programName: null }));
    const r2 = await matchPendingUnmatchedEmails({ admin, emailIds: [emailIds[2]], fastModelOverride: m2, skipClassify: true });
    expect(r2.autoLinked).toBe(0);
    const { data: e2 } = await admin.from("emails").select("ai_match_candidates").eq("id", emailIds[2]).single();
    expect(JSON.stringify(e2?.ai_match_candidates)).toContain(studentIds[3]);
  });

  it("A3/A4/A5: rate_too_small with 1 accepted + 9 submitted, status nulls rate, human edit survives failing build, refusal sync persists", async () => {
    const emp = createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    await emp.auth.signInWithPassword({ email: empEmail, password });

    const stats = (await agencyStatsTool({ supabase: emp }, { groupBy: "university", fieldCode })) as { n: number; decided: number; too_small: boolean; rate_too_small: boolean; acceptance_rate: number };
    expect(stats.n).toBe(10);
    expect(stats.decided).toBe(1);
    expect(stats.too_small).toBe(false);
    expect(stats.rate_too_small).toBe(true);
    expect(stats.acceptance_rate).toBe(1);

    const byStatus = (await agencyStatsTool({ supabase: emp }, { groupBy: "university", fieldCode, status: "accepted" })) as { acceptance_rate: number | null };
    expect(byStatus.acceptance_rate).toBeNull();

    // A4: human edit made while notes AI build fails is preserved!
    await admin.from("student_notes").insert({ student_id: studentIds[0], items: [{ id: "h1", kind: "fact", text: "Initial human", due_date: null, source_email_ids: [], edited_by_human: true, edited_by: empId, updated_at: new Date().toISOString() }] });
    await admin.from("student_notes").update({ items: [{ id: "h1", kind: "fact", text: "Updated during fail", due_date: null, source_email_ids: [], edited_by_human: true, edited_by: empId, updated_at: new Date().toISOString() }] }).eq("student_id", studentIds[0]);
    const failRes = await buildStudentNotes({ admin, studentId: studentIds[0], forceRebuild: true, fastModelOverride: mockJsonModel("{}", true), skipBudgetCheck: true });
    expect(failRes.status).toBe("failed");
    const { data: noteAfter } = await admin.from("student_notes").select("items, build_attempts").eq("student_id", studentIds[0]).single();
    expect(JSON.stringify(noteAfter?.items)).toContain("Updated during fail");
    expect(noteAfter?.build_attempts).toBe(1);

    // A5: syncRefusalReasonToApplications persists category & reason on confirmed refusal
    await syncRefusalReasonToApplications({
      admin,
      proposals: [{ kind: "application_status", applicationId: appIds[1], targetStatus: "refused", title: null, dueDate: null, documentCodes: [], amountMinor: null, currency: null, note: null }],
      refusalCategory: "language_level",
      refusalReason: "Niveau C1 requis",
    });
    const { data: appRef } = await admin.from("applications").select("refusal_reason_category, refusal_reason").eq("id", appIds[1]).single();
    expect(appRef).toEqual({ refusal_reason_category: "language_level", refusal_reason: "Niveau C1 requis" });
  });
});
