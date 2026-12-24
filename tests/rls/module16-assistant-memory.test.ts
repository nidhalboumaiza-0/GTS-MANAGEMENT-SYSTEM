import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import type { Database } from "@/lib/supabase/database.types";
import { getEmailTool, listEmailsTool } from "@/features/assistant/tools/email-catalog-tools";
import { getStudentFileTool } from "@/features/assistant/tools/student-tools";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

async function signInTemp(email: string, password: string) {
  const sb = createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return sb;
}

describe("Module 16 RLS: student_notes, private chat_threads, reply_templates & read-only tools", () => {
  const admin = createServiceClient();
  const runId = Date.now();
  const password = `Rls16!${crypto.randomBytes(6).toString("hex")}`;
  const admEmail = `e2e-rls16-adm-${runId}@example.com`;
  const empEmail = `e2e-rls16-emp-${runId}@example.com`;
  let admId: string | null = null;
  let empId: string | null = null;
  let studentId: string | null = null;
  let restrictedEmailId: string | null = null;
  let empThreadId: string | null = null;

  beforeAll(async () => {
    const [{ data: fr }, { data: master }] = await Promise.all([
      admin.from("countries").select("id").eq("code", "fr").single(),
      admin.from("levels").select("id").eq("code", "master").single(),
    ]);
    const [au, eu] = await Promise.all([
      admin.auth.admin.createUser({ email: admEmail, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: empEmail, password, email_confirm: true }),
    ]);
    admId = au.data.user!.id;
    empId = eu.data.user!.id;
    await admin.from("profiles").insert([
      { id: admId, full_name: "RLS16 Adm", role: "admin", is_active: true, must_change_password: false },
      { id: empId, full_name: "RLS16 Emp", role: "employee", is_active: true, must_change_password: false },
    ]);

    const { data: stu } = await admin.from("students").insert({
      first_name: "Rls",
      last_name: `Mod16_${runId}`,
      country_id: fr!.id,
      level_id: master!.id,
      created_by: empId,
      assigned_to: empId,
      passport_number: "SECRET999",
    }).select("id").single();
    studentId = stu!.id;

    const { data: rem } = await admin.from("emails").insert({
      message_id: `<rls16-res-${runId}@example.com>`,
      student_id: studentId,
      sender: "security@example.com",
      subject: "Verification code 123456",
      is_restricted: true,
      received_at: new Date().toISOString(),
    }).select("id").single();
    restrictedEmailId = rem!.id;

    const { data: th } = await admin.from("chat_threads").insert({
      user_id: empId,
      title: "Private employee thread",
    }).select("id").single();
    empThreadId = th!.id;

    await admin.from("student_notes").insert({
      student_id: studentId,
      items: [{ id: "h1", kind: "fact", text: "Human fact", due_date: null, source_email_ids: [], edited_by_human: true, edited_by: empId, updated_at: new Date().toISOString() }],
    });
  });

  afterAll(async () => {
    if (empThreadId) await admin.from("chat_threads").delete().eq("id", empThreadId);
    if (restrictedEmailId) await admin.from("emails").delete().eq("id", restrictedEmailId);
    if (studentId) await admin.from("students").delete().eq("id", studentId);
    if (empId) {
      await admin.from("profiles").delete().eq("id", empId);
      await admin.auth.admin.deleteUser(empId);
    }
    if (admId) {
      await admin.from("profiles").delete().eq("id", admId);
      await admin.auth.admin.deleteUser(admId);
    }
  });

  it("keeps chat_threads private even from admin, blocks employee reply_template writes, and protects human note flag & tools", async () => {
    const [admClient, empClient] = await Promise.all([signInTemp(admEmail, password), signInTemp(empEmail, password)]);

    // Admin CANNOT read employee's private chat thread
    const { data: admThreads } = await admClient.from("chat_threads").select("id").eq("id", empThreadId!);
    expect(admThreads ?? []).toHaveLength(0);

    // Employee CANNOT insert a reply template
    const { error: tplErr } = await empClient.from("reply_templates").insert({ name: "Hack", language: "fr", category: "general", body: "No" });
    expect(tplErr).not.toBeNull();

    // Employee CANNOT clear edited_by_human on an existing human-edited note item
    const { error: noteErr } = await empClient.from("student_notes").update({
      items: [{ id: "h1", kind: "fact", text: "Tampered", due_date: null, source_email_ids: [], edited_by_human: false, edited_by: null, updated_at: new Date().toISOString() }],
    }).eq("student_id", studentId!);
    expect(noteErr).not.toBeNull();

    // Read-only tools exclude restricted emails and passport numbers
    const listRes = await listEmailsTool({ supabase: empClient }, { studentId: studentId!, limit: 15 });
    expect((listRes.items ?? []).some((e) => e.id === restrictedEmailId)).toBe(false);
    const getRes = await getEmailTool({ supabase: empClient }, { emailId: restrictedEmailId! });
    expect(getRes.found).toBe(false);
    const fileRes = await getStudentFileTool({ supabase: empClient }, { studentId: studentId! });
    expect(JSON.stringify(fileRes)).not.toContain("SECRET999");
  });
});
