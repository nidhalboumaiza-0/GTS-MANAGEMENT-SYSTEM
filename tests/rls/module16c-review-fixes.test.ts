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
import { assertNoDbError, makeTestEmail, makeTestTag } from "../helpers/test-prefix";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";
import { createIsolatedCatalogFixture, type IsolatedCatalogFixture } from "./rls-catalog-fixture";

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
  const emp1Email = makeTestEmail("fix16c", "emp1", runId);
  const emp2Email = makeTestEmail("fix16c", "emp2", runId);
  let emp1Id: string | null = null;
  let emp2Id: string | null = null;
  let catalog: IsolatedCatalogFixture | null = null;
  let bankTypeId: string | null = null;
  let studentId: string | null = null;
  let tplId: string | null = null;
  let bankFileId: string | null = null;
  let bankDocId: string | null = null;
  let fileRecordId: string | null = null;
  const tplPath = `pdf-templates/${crypto.randomUUID()}.pdf`;

  beforeAll(async () => {
    catalog = await createIsolatedCatalogFixture(admin, "fix16c", runId);
    const { data: bankType, error: btErr } = await admin
      .from("document_types")
      .insert({ code: makeTestTag("bank_fix16c", runId), name_fr: "Bank", name_en: "Bank", name_ar: "بنك", is_sensitive: true, is_active: true })
      .select("id")
      .single();
    assertNoDbError("fix16c.bankType", btErr);
    bankTypeId = bankType!.id;
    const [u1, u2] = await Promise.all([
      admin.auth.admin.createUser({ email: emp1Email, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: emp2Email, password, email_confirm: true }),
    ]);
    emp1Id = u1.data.user!.id; emp2Id = u2.data.user!.id;
    await admin.from("profiles").insert([
      { id: emp1Id, full_name: makeTestTag("emp1_fix16c", runId), role: "employee", is_active: true, must_change_password: false },
      { id: emp2Id, full_name: makeTestTag("emp2_fix16c", runId), role: "employee", is_active: true, must_change_password: false },
    ]);
    const { data: stu } = await admin.from("students").insert({
      first_name: "Amine", last_name: makeTestTag("stu_fix16c", runId), country_id: catalog.c1Id, level_id: catalog.masId, created_by: emp1Id, assigned_to: emp1Id,
    }).select("id").single();
    studentId = stu!.id;

    const { data: tpl } = await admin.from("pdf_form_templates").insert({
      name: makeTestTag("tpl_fix16c", runId), storage_path: tplPath, file_hash: crypto.createHash("sha256").update(tplPath).digest("hex"),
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
    const { data: sd } = await admin.from("student_documents").insert({ student_id: studentId, student_file_id: fileRecordId, document_type_id: bankTypeId, is_required: true }).select("id").single();
    bankDocId = sd!.id;
    const { data: df } = await admin.from("document_files").insert({
      student_id: studentId, student_document_id: bankDocId,
      storage_path: `${studentId}/${bankDocId}/${crypto.randomUUID()}.pdf`,
      original_name: "releve.pdf", mime_type: "application/pdf", size: 120, uploaded_by: emp1Id,
    }).select("id").single();
    bankFileId = df!.id;
  });

  afterAll(async () => {
    if (bankFileId) assertNoDbError("fix16c.df", (await admin.from("document_files").delete().eq("id", bankFileId)).error);
    if (bankDocId) assertNoDbError("fix16c.sd", (await admin.from("student_documents").delete().eq("id", bankDocId)).error);
    if (fileRecordId) assertNoDbError("fix16c.sf", (await admin.from("student_files").delete().eq("id", fileRecordId)).error);
    if (tplId) assertNoDbError("fix16c.tpl", (await admin.from("pdf_form_templates").delete().eq("id", tplId)).error);
    if (studentId) {
      assertNoDbError("fix16c.id", (await admin.from("student_identity").delete().eq("student_id", studentId)).error);
      assertNoDbError("fix16c.stu", (await admin.from("students").delete().eq("id", studentId)).error);
    }
    if (bankTypeId) assertNoDbError("fix16c.bt", (await admin.from("document_types").delete().eq("id", bankTypeId)).error);
    if (catalog) {
      assertNoDbError("fix16c.reqs", (await admin.from("requirements").delete().in("country_id", catalog.countryIds)).error);
      assertNoDbError("fix16c.dt", (await admin.from("document_types").delete().in("id", catalog.docTypeIds)).error);
      assertNoDbError("fix16c.lvl", (await admin.from("levels").delete().in("id", catalog.levelIds)).error);
      assertNoDbError("fix16c.cnt", (await admin.from("countries").delete().in("id", catalog.countryIds)).error);
    }
    const ids = [emp1Id, emp2Id].filter((v): v is string => Boolean(v));
    if (ids.length) assertNoDbError("fix16c.profs", (await admin.from("profiles").delete().in("id", ids)).error);
    for (const id of ids) assertNoDbError("fix16c.auth", (await admin.auth.admin.deleteUser(id)).error);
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
