import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { queryCandidatePool } from "@/features/emails/ai/match-candidates-query";
import { pickAutoLinkCandidate, scoreStudentCandidates } from "@/features/emails/ai/match-scoring";
import { ASSISTANT_TOOL_REGISTRY } from "@/features/assistant/tools/registry";
import type { Database } from "@/lib/supabase/database.types";
import { assertNoDbError, makeTestEmail, makeTestTag } from "../helpers/test-prefix";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";
import { createIsolatedCatalogFixture, type IsolatedCatalogFixture } from "./rls-catalog-fixture";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

async function signInTemp(email: string, password: string) {
  const sb = createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return sb;
}

describe("Module 16 Review Fixes (Part A) live DB & RLS tests", () => {
  const admin = createServiceClient();
  const runId = Date.now();
  const password = `Fix16!${crypto.randomBytes(6).toString("hex")}`;
  const empEmail = makeTestEmail("fix16", "emp", runId);
  let empId: string | null = null;
  let catalog: IsolatedCatalogFixture | null = null;
  const studentIds: string[] = [];
  const emailIds: string[] = [];
  let uniId: string | null = null;

  const uniqueLast = `Zqrfix${runId}`;
  const refUnique = `REF-UNIQ-${runId}`;
  const refShared = `REF-DUP-${runId}`;
  const passRaw = `ab ${String(runId).slice(-6)}-9`;
  const passNorm = passRaw.toUpperCase().replace(/[^A-Z0-9]/g, "");

  beforeAll(async () => {
    catalog = await createIsolatedCatalogFixture(admin, "fix16", runId);
    const { data: uni, error: uErr } = await admin
      .from("universities")
      .insert({ name: makeTestTag("uni_fix16", runId), country_id: catalog.c1Id, is_active: true })
      .select("id")
      .single();
    assertNoDbError("fix16.uni", uErr);
    uniId = uni!.id;

    const eu = await admin.auth.admin.createUser({ email: empEmail, password, email_confirm: true });
    empId = eu.data.user!.id;
    await admin.from("profiles").insert({ id: empId, full_name: makeTestTag("emp_fix16", runId), role: "employee", is_active: true, must_change_password: false });

    const { data: sRows } = await admin.from("students").insert([
      { first_name: "Salma", last_name: uniqueLast, country_id: catalog.c1Id, level_id: catalog.masId, created_by: empId, assigned_to: empId, passport_number: passRaw },
      { first_name: "Salma", last_name: uniqueLast, country_id: catalog.c1Id, level_id: catalog.masId, created_by: empId, assigned_to: empId, passport_number: `ZZ${String(runId).slice(-6)}1` },
    ]).select("id");
    for (const r of sRows ?? []) studentIds.push(r.id);

    const { data: eRows } = await admin.from("emails").insert([
      { message_id: `<${makeTestTag("fix16_u", runId)}@example.com>`, student_id: studentIds[0], sender: "uni@example.org", subject: "Ref email", extracted: { referenceNumber: refUnique }, is_restricted: false, body_text: `Passport ${passNorm} details`, received_at: new Date().toISOString() },
      { message_id: `<${makeTestTag("fix16_d1", runId)}@example.com>`, student_id: studentIds[0], sender: "uni@example.org", subject: "Dup ref 1", extracted: { referenceNumber: refShared }, is_restricted: false, received_at: new Date().toISOString() },
      { message_id: `<${makeTestTag("fix16_d2", runId)}@example.com>`, student_id: studentIds[1], sender: "uni@example.org", subject: "Dup ref 2", extracted: { referenceNumber: refShared }, is_restricted: false, received_at: new Date().toISOString() },
    ]).select("id");
    for (const r of eRows ?? []) emailIds.push(r.id);
  });

  afterAll(async () => {
    if (emailIds.length) assertNoDbError("fix16.emails", (await admin.from("emails").delete().in("id", emailIds)).error);
    if (studentIds.length) {
      assertNoDbError("fix16.notes", (await admin.from("student_notes").delete().in("student_id", studentIds)).error);
      assertNoDbError("fix16.students", (await admin.from("students").delete().in("id", studentIds)).error);
    }
    if (uniId) assertNoDbError("fix16.uniDel", (await admin.from("universities").delete().eq("id", uniId)).error);
    if (catalog) {
      assertNoDbError("fix16.reqs", (await admin.from("requirements").delete().in("country_id", catalog.countryIds)).error);
      assertNoDbError("fix16.dt", (await admin.from("document_types").delete().in("id", catalog.docTypeIds)).error);
      assertNoDbError("fix16.lvl", (await admin.from("levels").delete().in("id", catalog.levelIds)).error);
      assertNoDbError("fix16.cnt", (await admin.from("countries").delete().in("id", catalog.countryIds)).error);
    }
    if (empId) {
      assertNoDbError("fix16.prof", (await admin.from("profiles").delete().eq("id", empId)).error);
      assertNoDbError("fix16.auth", (await admin.auth.admin.deleteUser(empId)).error);
    }
  });

  it("A1/A3/A4: finds students via service-role name, normalized passport, and linked-email references without auto-linking duplicates", async () => {
    const emptyExt = { fullNameLatin: `Salma ${uniqueLast}`, fullNameArabic: null, dateOfBirth: null, universityName: null, programName: null, passportNumber: null, referenceNumbers: [], appointmentNumber: null, nationality: null };

    // A1: Two students with same name -> both returned, NOT auto-linked
    const byName = await queryCandidatePool(admin, emptyExt, [], []);
    expect(byName.students.filter((s) => studentIds.includes(s.id))).toHaveLength(2);
    const nameCands = scoreStudentCandidates({ extracted: emptyExt, students: byName.students, applications: byName.applications });
    expect(pickAutoLinkCandidate(nameCands)).toBeNull();

    // A4: Normalized passport lookup works despite spaces/dashes/lowercase
    const byPass = await queryCandidatePool(admin, { ...emptyExt, fullNameLatin: null }, [passNorm], []);
    expect(byPass.students.map((s) => s.id)).toContain(studentIds[0]);

    // A3: Unique reference auto-links; shared reference stays candidates-only
    const byUniqRef = await queryCandidatePool(admin, { ...emptyExt, fullNameLatin: null }, [], [refUnique.replace(/-/g, "")]);
    const uniqCands = scoreStudentCandidates({ extracted: { ...emptyExt, fullNameLatin: null }, students: byUniqRef.students, applications: byUniqRef.applications, knownReferenceMatches: byUniqRef.referenceMatches });
    expect(pickAutoLinkCandidate(uniqCands)?.studentId).toBe(studentIds[0]);

    const byDupRef = await queryCandidatePool(admin, { ...emptyExt, fullNameLatin: null }, [], [refShared.replace(/-/g, "")]);
    const dupCands = scoreStudentCandidates({ extracted: { ...emptyExt, fullNameLatin: null }, students: byDupRef.students, applications: byDupRef.applications, knownReferenceMatches: byDupRef.referenceMatches });
    expect(dupCands).toHaveLength(2);
    expect(pickAutoLinkCandidate(dupCands)).toBeNull();
  });

  it("A1/A5/A6: blocks employee from service-role RPC & edited_by_human=false writes, and runs all 10 tools cleanly", async () => {
    const empClient = await signInTemp(empEmail, password);

    const { error: matchDeny } = await empClient.rpc("match_students_by_name", { p_name: uniqueLast, p_limit: 5 });
    expect(matchDeny).not.toBeNull();

    // A5: client cannot insert AI note item with edited_by_human=false
    const { error: insAiErr } = await empClient.from("student_notes").insert({
      student_id: studentIds[0],
      items: [{ id: "fake-ai", kind: "fact", text: "Forged", due_date: null, source_email_ids: [], edited_by_human: false, edited_by: null, updated_at: new Date().toISOString() }],
    });
    expect(insAiErr).not.toBeNull();

    // A6: run all 10 tools as employee; verify zero errors & passport masking on get_email
    const sampleInputs: Record<string, unknown> = {
      find_student: { query: uniqueLast },
      get_student_file: { studentId: studentIds[0] },
      get_student_notes: { studentId: studentIds[0] },
      list_applications: { studentId: studentIds[0] },
      list_emails: { studentId: studentIds[0], limit: 10 },
      get_email: { emailId: emailIds[0] },
      search_emails: { query: "Ref", studentId: studentIds[0], limit: 10 },
      get_reply_templates: { language: "fr" },
      get_university: { universityId: uniId! },
      search_catalog: { countryCode: "de", levelCode: "master", limit: 5 },
      agency_stats: { groupBy: "country" },
      student_history: { studentId: studentIds[0] },
      similar_cases: { studentId: studentIds[0], limit: 10 },
      refusal_patterns: {},
      get_student_identity: { studentId: studentIds[0] },
    };

    for (const tool of ASSISTANT_TOOL_REGISTRY) {
      const out = (await tool.execute({ supabase: empClient }, sampleInputs[tool.name])) as Record<string, unknown>;
      if (tool.name === "get_student_identity") {
        expect(out.error).toBe("identity_ai_disabled");
      } else {
        expect(out.error, `tool ${tool.name} failed`).toBeUndefined();
      }
      if (tool.name === "get_email") {
        expect(JSON.stringify(out)).not.toContain(passNorm);
        expect(JSON.stringify(out)).toContain("[passport]");
      }
    }
  });
});
