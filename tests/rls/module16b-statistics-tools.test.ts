import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  agencyStatsTool,
  refusalPatternsTool,
  similarCasesTool,
  studentHistoryTool,
} from "@/features/assistant/tools/stats-tools";
import type { Database } from "@/lib/supabase/database.types";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

async function signInTemp(email: string, password: string) {
  const sb = createClient<Database>(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return sb;
}

async function attachStudentDoc(
  admin: ReturnType<typeof createServiceClient>,
  studentId: string,
  fileId: string | undefined,
  docTypeId: string,
  note?: string,
) {
  const { data: existing } = await admin.from("student_documents").select("id").eq("student_id", studentId).eq("document_type_id", docTypeId).limit(1).maybeSingle();
  const payload = { status: "validated" as const, ...(note ? { note } : {}) };
  if (existing) {
    const { error } = await admin.from("student_documents").update(payload).eq("id", existing.id);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await admin.from("student_documents").insert({ student_id: studentId, student_file_id: fileId, document_type_id: docTypeId, ...payload } as unknown as Database["public"]["Tables"]["student_documents"]["Insert"]);
  if (error) throw new Error(error.message);
}

describe("Module 16B: statistics tools (live SQL, RLS, Rule 22, anonymization)", () => {
  const admin = createServiceClient();
  const runId = Date.now();
  const password = `Stat16b!${crypto.randomBytes(6).toString("hex")}`;
  const empEmail = `e2e-stat16b-emp-${runId}@example.com`;
  const disEmail = `e2e-stat16b-dis-${runId}@example.com`;
  const fieldCode = `stat16b_${runId}`;
  const secretName = `Zxhidden${runId}`;

  let empId: string | null = null;
  let disId: string | null = null;
  let fieldId: string | null = null;
  let uniMainId: string | null = null;
  let uniSecondId: string | null = null;
  const programIds: string[] = [];
  const studentIds: string[] = [];
  const appIds: string[] = [];
  const emailIds: string[] = [];
  let sensitiveDocCode = "";

  beforeAll(async () => {
    const [{ data: fr }, { data: master }, { data: sensDoc }, { data: langDoc }] = await Promise.all([
      admin.from("countries").select("id").eq("code", "fr").single(),
      admin.from("levels").select("id").eq("code", "master").single(),
      admin.from("document_types").select("id, code").eq("is_sensitive", true).limit(1).single(),
      admin.from("document_types").select("id, code").eq("code", "language_certificate").single(),
    ]);
    sensitiveDocCode = sensDoc!.code;

    const eu = await admin.auth.admin.createUser({ email: empEmail, password, email_confirm: true });
    empId = eu.data.user!.id;
    const du = await admin.auth.admin.createUser({ email: disEmail, password, email_confirm: true });
    disId = du.data.user!.id;
    await admin.from("profiles").insert([
      { id: empId, full_name: `Stat16b Emp ${runId}`, role: "employee", is_active: true, must_change_password: false },
      { id: disId, full_name: `Stat16b Dis ${runId}`, role: "employee", is_active: false, must_change_password: false },
    ]);

    const { data: fRow, error: fErr } = await admin.from("study_fields").insert({ code: fieldCode, name_fr: `Champ ${runId}`, name_en: `Field ${runId}`, name_ar: `مجال ${runId}`, is_active: true }).select("id").single();
    if (fErr) throw new Error(fErr.message);
    fieldId = fRow.id;

    const { data: uRows, error: uErr } = await admin.from("universities").insert([
      { country_id: fr!.id, name: `Stat16b Main Uni ${runId}`, is_active: true, is_free: true },
      { country_id: fr!.id, name: `Stat16b Second Uni ${runId}`, is_active: true, is_free: true },
    ]).select("id");
    if (uErr) throw new Error(uErr.message);
    uniMainId = uRows[0].id;
    uniSecondId = uRows[1].id;

    const { data: pRows, error: pErr } = await admin.from("university_programs").insert([
      { university_id: uniMainId, name: `Stat16b Prog A ${runId}`, study_field_id: fieldId, level_id: master!.id, is_free: true },
      { university_id: uniMainId, name: `Stat16b Prog B ${runId}`, study_field_id: fieldId, level_id: master!.id, is_free: true },
    ]).select("id");
    if (pErr) throw new Error(pErr.message);
    for (const r of pRows) programIds.push(r.id);

    const { data: sRows, error: sErr } = await admin.from("students").insert([0, 1, 2, 3].map((i) => ({
      first_name: `${secretName}${i}`, last_name: `Last${runId}`, country_id: fr!.id, level_id: master!.id, desired_study_field_id: fieldId, created_by: empId!, assigned_to: empId!,
    }))).select("id");
    if (sErr) throw new Error(sErr.message);
    for (const r of sRows) studentIds.push(r.id);

    const { data: aRows, error: aErr } = await admin
      .from("applications")
      .insert([
        // Student 0 (target): accepted (10d), refused (grades), submitted
        { student_id: studentIds[0], university_id: uniMainId, program_id: programIds[0], status: "accepted", applied_on: "2029-03-01", is_free: true },
        { student_id: studentIds[0], university_id: uniSecondId, status: "refused", applied_on: "2029-03-02", is_free: true },
        { student_id: studentIds[0], university_id: uniMainId, program_id: programIds[1], status: "submitted", applied_on: "2029-03-05", is_free: true },
        // Student 1: accepted (20d), refused (unstated)
        { student_id: studentIds[1], university_id: uniMainId, program_id: programIds[0], status: "accepted", applied_on: "2029-03-01", is_free: true },
        { student_id: studentIds[1], university_id: uniMainId, program_id: programIds[1], status: "refused", applied_on: "2029-03-04", is_free: true },
        // Student 2: refused (via email language_level), withdrawn
        { student_id: studentIds[2], university_id: uniMainId, program_id: programIds[0], status: "refused", applied_on: "2029-03-06", is_free: true },
        { student_id: studentIds[2], university_id: uniSecondId, status: "withdrawn", applied_on: "2029-03-07", is_free: true },
        // Student 3: accepted
        { student_id: studentIds[3], university_id: uniSecondId, status: "accepted", applied_on: "2029-03-08", is_free: true },
      ] as Database["public"]["Tables"]["applications"]["Insert"][])
      .select("id");
    if (aErr) throw new Error(aErr.message);
    for (const r of aRows) appIds.push(r.id);

    // Wait: set decided_at + refusal_reason directly (trigger sets decided_at on insert/update)
    await admin.from("applications").update({ decided_at: "2029-03-11T12:00:00Z" }).eq("id", appIds[0]);
    await admin
      .from("applications")
      .update({ decided_at: "2029-03-12T12:00:00Z", refusal_reason_category: "grades", refusal_reason: "Moyenne insuffisante" } as unknown as Database["public"]["Tables"]["applications"]["Update"])
      .eq("id", appIds[1]);
    await admin.from("applications").update({ decided_at: "2029-03-21T12:00:00Z" }).eq("id", appIds[3]);
    await admin.from("applications").update({ decided_at: "2029-03-14T12:00:00Z" }).eq("id", appIds[4]);
    await admin.from("applications").update({ decided_at: "2029-03-16T12:00:00Z" }).eq("id", appIds[5]);
    await admin.from("applications").update({ decided_at: null }).eq("id", appIds[7]);

    // Student 0 docs: one sensitive (excluded), one language_certificate with B2
    const { data: appFile } = await admin.from("student_files").select("id").eq("student_id", studentIds[0]).eq("kind", "application").limit(1).maybeSingle();
    await attachStudentDoc(admin, studentIds[0], appFile?.id, sensDoc!.id);
    await attachStudentDoc(admin, studentIds[0], appFile?.id, langDoc!.id, "DELF B2 obtenu");

    // Emails: non-restricted refusal reason for appIds[5], restricted refusal email for appIds[4] (must be ignored)
    const { data: eRows, error: eErr } = await admin
      .from("emails")
      .insert([
        { message_id: `<stat16b-lang-${runId}@example.com>`, student_id: studentIds[2], application_id: appIds[5], sender: "adm@uni.org", subject: "Refus langue", category: "refusal", refusal_reason_category: "language_level", refusal_reason: "C1 requis", is_restricted: false, received_at: "2029-03-16T10:00:00Z" },
        { message_id: `<stat16b-rest-${runId}@example.com>`, student_id: studentIds[1], application_id: appIds[4], sender: "sec@uni.org", subject: "Code secret", category: "refusal", refusal_reason_category: "quota", refusal_reason: "Ne doit pas fuiter", is_restricted: true, received_at: "2029-03-14T10:00:00Z" },
      ] as unknown as Database["public"]["Tables"]["emails"]["Insert"][])
      .select("id");
    if (eErr) throw new Error(eErr.message);
    for (const r of eRows) emailIds.push(r.id);
  });

  afterAll(async () => {
    if (emailIds.length) await admin.from("emails").delete().in("id", emailIds);
    if (appIds.length) await admin.from("applications").delete().in("id", appIds);
    if (studentIds.length) {
      await admin.from("student_documents").delete().in("student_id", studentIds);
      await admin.from("students").delete().in("id", studentIds);
    }
    const unis = [uniMainId, uniSecondId].filter((v): v is string => Boolean(v));
    if (programIds.length) await admin.from("university_programs").delete().in("id", programIds);
    if (unis.length) await admin.from("universities").delete().in("id", unis);
    if (fieldId) await admin.from("study_fields").delete().eq("id", fieldId);
    const profs = [empId, disId].filter((v): v is string => Boolean(v));
    if (profs.length) await admin.from("profiles").delete().in("id", profs);
    if (empId) await admin.auth.admin.deleteUser(empId);
    if (disId) await admin.auth.admin.deleteUser(disId);
  });

  it("computes exact agency_stats, student_history, anonymized similar_cases, and refusal_patterns", async () => {
    const emp = await signInTemp(empEmail, password);

    const stats = (await agencyStatsTool(
      { supabase: emp },
      { groupBy: "university", fieldCode, from: "2029-03-01", to: "2029-03-31" },
    )) as { n: number; too_small: boolean; accepted: number; refused: number; acceptance_rate: number; groups: Array<Record<string, unknown>> };
    expect(stats.n).toBe(8);
    expect(stats.too_small).toBe(false);
    expect(stats.accepted).toBe(3);
    expect(stats.refused).toBe(3);
    expect(stats.acceptance_rate).toBe(0.5);
    const mainGrp = stats.groups.find((g) => g.key === uniMainId);
    expect(mainGrp?.applications).toBe(5);
    expect(mainGrp?.too_small).toBe(false);
    const secGrp = stats.groups.find((g) => g.key === uniSecondId);
    expect(secGrp?.applications).toBe(3);
    expect(secGrp?.too_small).toBe(true);

    // student_history excludes sensitive docs and returns B2 language certificate + refusal reason
    const hist = (await studentHistoryTool({ supabase: emp }, { studentId: studentIds[0] })) as {
      found: boolean;
      n: number;
      too_small: boolean;
      applications: Array<{ status: string; refusal_reason_category: string | null }>;
      documents: Array<{ code: string }>;
      language_certificates: Array<{ detected_level: string | null }>;
    };
    expect(hist.found).toBe(true);
    expect(hist.n).toBe(3);
    expect(hist.too_small).toBe(true);
    expect(hist.applications.find((a) => a.status === "refused")?.refusal_reason_category).toBe("grades");
    expect(hist.documents.map((d) => d.code)).not.toContain(sensitiveDocCode);
    expect(hist.language_certificates[0]?.detected_level).toBe("B2");

    // similar_cases returns peer outcomes with ZERO student names
    const sim = (await similarCasesTool({ supabase: emp }, { studentId: studentIds[0], limit: 20 })) as {
      student_count: number;
      n: number;
      too_small: boolean;
      summary: { accepted: number; refused: number; pending: number; withdrawn: number; acceptance_rate: number };
    };
    expect(sim.student_count).toBe(3);
    expect(sim.n).toBe(5);
    expect(sim.too_small).toBe(false);
    expect(sim.summary).toMatchObject({ accepted: 2, refused: 2, pending: 0, withdrawn: 1, acceptance_rate: 0.5 });
    expect(JSON.stringify(sim)).not.toContain(secretName);
    expect(JSON.stringify(sim)).not.toContain(`Last${runId}`);

    // refusal_patterns ignores restricted email (quota) and counts unstated refusal honestly
    const refMain = (await refusalPatternsTool({ supabase: emp }, { universityId: uniMainId!, from: "2029-03-01", to: "2029-03-31" })) as {
      n: number;
      too_small: boolean;
      unstated_count: number;
      by_reason: Array<{ reason_category: string; count: number }>;
    };
    expect(refMain.n).toBe(2);
    expect(refMain.too_small).toBe(true);
    expect(refMain.unstated_count).toBe(1);
    expect(refMain.by_reason.map((r) => r.reason_category)).not.toContain("quota");
    expect(refMain.by_reason.map((r) => r.reason_category)).toEqual(expect.arrayContaining(["language_level", "unstated"]));
  });

  it("blocks disabled employee from all 4 statistics tools", async () => {
    const dis = await signInTemp(disEmail, password);
    expect(((await agencyStatsTool({ supabase: dis }, { groupBy: "country" })) as { error?: string }).error).toBeDefined();
    expect(((await studentHistoryTool({ supabase: dis }, { studentId: studentIds[0] })) as { error?: string }).error).toBeDefined();
    expect(((await similarCasesTool({ supabase: dis }, { studentId: studentIds[0], limit: 10 })) as { error?: string }).error).toBeDefined();
    expect(((await refusalPatternsTool({ supabase: dis }, {})) as { error?: string }).error).toBeDefined();
  });
});
