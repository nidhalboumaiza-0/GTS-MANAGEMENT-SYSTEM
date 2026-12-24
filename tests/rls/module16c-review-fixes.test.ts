import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let mockSession: { user: { id: string }; supabase: ReturnType<typeof createClient<Database>> } | null = null;
vi.mock("@/lib/auth", () => ({
  requireUser: async () => {
    if (!mockSession) throw new Error("No mock session");
    return mockSession;
  },
}));

import type { Database } from "@/lib/supabase/database.types";
import {
  confirmPassportIdentityAction,
  readPassportDocumentAction,
  saveStudentIdentityAction,
  saveTemplateMappingAction,
} from "@/features/pdf-forms/actions";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

async function signIn(email: string, password: string) {
  const sb = createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error(error?.message ?? "login failed");
  return { sb, userId: data.user.id };
}

describe("Module 16C review fixes: PATCH preservation (A1), forged doc refusal (A10), 0-row check (A11)", () => {
  const admin = createServiceClient();
  const runId = Date.now();
  const password = `Fix16c!${crypto.randomBytes(6).toString("hex")}`;
  const emp1Email = `e2e-fix16c-1-${runId}@example.com`;
  const emp2Email = `e2e-fix16c-2-${runId}@example.com`;
  let emp1Id: string | null = null;
  let emp2Id: string | null = null;
  let studentId: string | null = null;
  let tplId: string | null = null;
  let bankFileId: string | null = null;
  let bankDocId: string | null = null;
  let fileRecordId: string | null = null;
  const tplPath = `pdf-templates/${crypto.randomUUID()}.pdf`;

  beforeAll(async () => {
    const [{ data: fr }, { data: master }, { data: bankType }] = await Promise.all([
      admin.from("countries").select("id").eq("code", "fr").single(),
      admin.from("levels").select("id").eq("code", "master").single(),
      admin.from("document_types").select("id").eq("code", "bank_statement").single(),
    ]);
    const [u1, u2] = await Promise.all([
      admin.auth.admin.createUser({ email: emp1Email, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: emp2Email, password, email_confirm: true }),
    ]);
    emp1Id = u1.data.user!.id; emp2Id = u2.data.user!.id;
    await admin.from("profiles").insert([
      { id: emp1Id, full_name: "Fix16c Emp1", role: "employee", is_active: true, must_change_password: false },
      { id: emp2Id, full_name: "Fix16c Emp2", role: "employee", is_active: true, must_change_password: false },
    ]);
    const { data: stu } = await admin.from("students").insert({
      first_name: "Amine", last_name: `Fix16c${runId}`, country_id: fr!.id, level_id: master!.id, created_by: emp1Id, assigned_to: emp1Id,
    }).select("id").single();
    studentId = stu!.id;

    const { data: tpl } = await admin.from("pdf_form_templates").insert({
      name: `Fix16c Tpl ${runId}`, storage_path: tplPath, file_hash: crypto.createHash("sha256").update(tplPath).digest("hex"),
      form_type: "flat", page_count: 1, file_size: 512, mapping: [], created_by: emp1Id,
    }).select("id").single();
    tplId = tpl!.id;

    const { data: existingSf } = await admin.from("student_files").select("id").eq("student_id", studentId).eq("kind", "application").maybeSingle();
    if (existingSf) {
      fileRecordId = existingSf.id;
    } else {
      const { data: sf } = await admin.from("student_files").insert({ student_id: studentId, kind: "application" }).select("id").single();
      fileRecordId = sf!.id;
    }
    const { data: sd } = await admin.from("student_documents").insert({ student_id: studentId, student_file_id: fileRecordId, document_type_id: bankType!.id, is_required: true }).select("id").single();
    bankDocId = sd!.id;
    const { data: df } = await admin.from("document_files").insert({
      student_id: studentId, student_document_id: bankDocId,
      storage_path: `${studentId}/${bankDocId}/${crypto.randomUUID()}.pdf`,
      original_name: "releve.pdf", mime_type: "application/pdf", size: 120, uploaded_by: emp1Id,
    }).select("id").single();
    bankFileId = df!.id;
  });

  afterAll(async () => {
    if (bankFileId) await admin.from("document_files").delete().eq("id", bankFileId);
    if (bankDocId) await admin.from("student_documents").delete().eq("id", bankDocId);
    if (fileRecordId) await admin.from("student_files").delete().eq("id", fileRecordId);
    if (tplId) await admin.from("pdf_form_templates").delete().eq("id", tplId);
    if (studentId) {
      await admin.from("student_identity").delete().eq("student_id", studentId);
      await admin.from("students").delete().eq("id", studentId);
    }
    const ids = [emp1Id, emp2Id].filter((v): v is string => Boolean(v));
    if (ids.length) await admin.from("profiles").delete().in("id", ids);
    for (const id of ids) await admin.auth.admin.deleteUser(id);
  });

  it("A1: PATCH preserves all untouched columns and passport confirm never wipes consent or marital status", async () => {
    const s1 = await signIn(emp1Email, password);
    mockSession = { user: { id: s1.userId }, supabase: s1.sb };

    const init = await saveStudentIdentityAction({
      studentId: studentId!, birthDate: "2003-04-12", birthPlace: "Tunis", birthCountry: "Tunisie",
      nationality: "Tunisienne", sex: "M", maritalStatus: "married", fatherName: "Ali",
      motherName: "Fatma", nationalIdNumber: "09123456", passportIssueDate: "2023-06-01",
      passportIssuingAuthority: "MI", aiConsentOn: "2026-12-24", locale: "fr",
    });
    expect(init.errorKey).toBeUndefined();

    // Patch ONLY 1 field -> the other 11 MUST stay intact.
    const patchRes = await saveStudentIdentityAction({ studentId: studentId!, birthPlace: "Sfax", locale: "fr" });
    expect(patchRes.errorKey).toBeUndefined();
    const { data: afterPatch } = await admin.from("student_identity").select("*").eq("student_id", studentId!).single();
    expect(afterPatch?.birth_place).toBe("Sfax");
    expect(afterPatch?.birth_date).toBe("2003-04-12");
    expect(afterPatch?.marital_status).toBe("married");
    expect(afterPatch?.father_name).toBe("Ali");
    expect(afterPatch?.mother_name).toBe("Fatma");
    expect(afterPatch?.national_id_number).toBe("09123456");
    expect(afterPatch?.ai_consent_on).toBe("2026-12-24");

    // Passport confirm with only nationality (3+ absent fields) -> nothing erased, consent & marital preserved.
    const conf = await confirmPassportIdentityAction({ studentId: studentId!, nationality: "TUN", locale: "fr" });
    expect(conf.errorKey).toBeUndefined();
    const { data: afterConf } = await admin.from("student_identity").select("*").eq("student_id", studentId!).single();
    expect(afterConf?.nationality).toBe("TUN");
    expect(afterConf?.birth_place).toBe("Sfax");
    expect(afterConf?.marital_status).toBe("married");
    expect(afterConf?.ai_consent_on).toBe("2026-12-24");
  });

  it("A10: readPassportDocumentAction refuses a bank statement id before any AI call", async () => {
    const s1 = await signIn(emp1Email, password);
    mockSession = { user: { id: s1.userId }, supabase: s1.sb };
    const res = await readPassportDocumentAction({ documentFileId: bankFileId!, locale: "fr" });
    expect(res.errorKey).toBe("notIdentityDocument");
  });

  it("A11: saveTemplateMappingAction returns forbidden when RLS updates 0 rows", async () => {
    const s2 = await signIn(emp2Email, password);
    mockSession = { user: { id: s2.userId }, supabase: s2.sb };
    const res = await saveTemplateMappingAction({ templateId: tplId!, mapping: [], locale: "fr" });
    expect(res.errorKey).toBe("forbidden");
  });
});
