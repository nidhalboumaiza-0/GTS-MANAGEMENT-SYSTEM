import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

async function signInTemp(email: string, password: string) {
  const sb = createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return sb;
}

describe("Module 15E RLS: unmatched visibility & AI link Undo", () => {
  const admin = createServiceClient();
  const runId = Date.now();
  const password = `Rls15e!${crypto.randomBytes(6).toString("hex")}`;
  const empEmail = `e2e-rls15e-emp-${runId}@example.com`;
  let empId: string | null = null;
  let studentId: string | null = null;
  let unmatchedEmailId: string | null = null;
  let linkedEmailId: string | null = null;
  let changeId: string | null = null;

  beforeAll(async () => {
    const [{ data: fr }, { data: master }] = await Promise.all([
      admin.from("countries").select("id").eq("code", "fr").single(),
      admin.from("levels").select("id").eq("code", "master").single(),
    ]);
    const u = await admin.auth.admin.createUser({ email: empEmail, password, email_confirm: true });
    if (u.error || !u.data.user) throw new Error(u.error?.message ?? "createUser failed");
    empId = u.data.user.id;
    await admin.from("profiles").insert({ id: empId, full_name: "RLS15E Emp", role: "employee", is_active: true, must_change_password: false });

    const { data: stu } = await admin.from("students").insert({
      first_name: "Rls",
      last_name: `Mod15e_${runId}`,
      country_id: fr!.id,
      level_id: master!.id,
      created_by: empId,
      assigned_to: empId,
    }).select("id").single();
    studentId = stu!.id;

    const { data: emUnm } = await admin.from("emails").insert({
      message_id: `<rls15e-unm-${runId}@example.com>`,
      student_id: null,
      sender: "info@almaviva-visa.tn",
      subject: "Unmatched RLS test",
      is_restricted: false,
      ai_match_status: "candidates",
      ai_match_candidates: [{ studentId, studentName: "Rls Mod15e", applicationId: null, universityName: null, score: 0.98, tier: "sure", reasons: ["same_passport"] }],
      received_at: new Date().toISOString(),
    }).select("id").single();
    unmatchedEmailId = emUnm!.id;

    const { data: emLink } = await admin.from("emails").insert({
      message_id: `<rls15e-lnk-${runId}@example.com>`,
      student_id: studentId,
      matched_by: "ai",
      sender: "appointments@almaviva.com",
      subject: "Appointment linked by AI",
      is_restricted: false,
      ai_match_status: "matched",
      importance: 5,
      importance_reason: "RDV visa",
      received_at: new Date().toISOString(),
    }).select("id").single();
    linkedEmailId = emLink!.id;

    const { data: ch } = await admin.from("email_ai_changes").insert({
      email_id: linkedEmailId!,
      student_id: studentId,
      entity: "emails",
      entity_id: linkedEmailId!,
      field: "student_id",
      before_value: null,
      after_value: studentId,
      confidence: 0.98,
      model: "fake-fast",
      applied_by: "ai",
    }).select("id").single();
    changeId = ch!.id;
  });

  afterAll(async () => {
    if (changeId) await admin.from("email_ai_changes").delete().eq("id", changeId);
    if (unmatchedEmailId) await admin.from("emails").delete().eq("id", unmatchedEmailId);
    if (linkedEmailId) await admin.from("emails").delete().eq("id", linkedEmailId);
    if (studentId) await admin.from("students").delete().eq("id", studentId);
    if (empId) {
      await admin.from("profiles").delete().eq("id", empId);
      await admin.auth.admin.deleteUser(empId);
    }
  });

  it("hides unmatched emails and AI candidates from employees, and allows Undo of AI link back to Unmatched", async () => {
    const empClient = await signInTemp(empEmail, password);
    const { data: unmRows } = await empClient
      .from("emails")
      .select("id, ai_match_candidates")
      .eq("id", unmatchedEmailId!);
    expect(unmRows ?? []).toHaveLength(0);

    const { error: undoErr } = await empClient.rpc("undo_email_ai_change", { p_change_id: changeId! });
    expect(undoErr).toBeNull();

    const { data: afterEmail } = await admin
      .from("emails")
      .select("student_id, matched_by, ai_match_status")
      .eq("id", linkedEmailId!)
      .single();
    expect(afterEmail?.student_id).toBeNull();
    expect(afterEmail?.matched_by).toBeNull();
    expect(afterEmail?.ai_match_status).toBe("candidates");
  });
});
