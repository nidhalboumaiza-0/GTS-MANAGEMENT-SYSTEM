import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Database } from "@/lib/supabase/database.types";
import { assertNoDbError, makeTestEmail, makeTestTag } from "../helpers/test-prefix";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";
import { createIsolatedCatalogFixture, type IsolatedCatalogFixture } from "./rls-catalog-fixture";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

async function signIn(email: string, password: string) {
  const sb = createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return sb;
}

describe("Module 16C: live RLS on student_identity, pdf_form_templates, student_saved_forms & audit masking", () => {
  const admin = createServiceClient();
  const runId = Date.now();
  const password = `Pdf16c!${crypto.randomBytes(6).toString("hex")}`;
  const emp1Email = makeTestEmail("pdf16c", "emp1", runId);
  const emp2Email = makeTestEmail("pdf16c", "emp2", runId);
  const disEmail = makeTestEmail("pdf16c", "dis", runId);
  let emp1Id: string | null = null;
  let emp2Id: string | null = null;
  let disId: string | null = null;
  let catalog: IsolatedCatalogFixture | null = null;
  let studentId: string | null = null;
  let tplId: string | null = null;
  const tplPath = `pdf-templates/${crypto.randomUUID()}.pdf`;
  const formPath = () => `${studentId}/forms/${crypto.randomUUID()}.pdf`;
  let savedFormPath: string | null = null;
  const fakeHash = crypto.createHash("sha256").update(`tpl-${runId}`).digest("hex");

  beforeAll(async () => {
    catalog = await createIsolatedCatalogFixture(admin, "pdf16c", runId);
    const [u1, u2, ud] = await Promise.all([
      admin.auth.admin.createUser({ email: emp1Email, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: emp2Email, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: disEmail, password, email_confirm: true }),
    ]);
    emp1Id = u1.data.user!.id; emp2Id = u2.data.user!.id; disId = ud.data.user!.id;
    await admin.from("profiles").insert([
      { id: emp1Id, full_name: makeTestTag("emp1_16c", runId), role: "employee", is_active: true, must_change_password: false },
      { id: emp2Id, full_name: makeTestTag("emp2_16c", runId), role: "employee", is_active: true, must_change_password: false },
      { id: disId, full_name: makeTestTag("dis_16c", runId), role: "employee", is_active: false, must_change_password: false },
    ]);
    const { data: stu } = await admin.from("students").insert({
      first_name: "Test", last_name: makeTestTag("stu_16c", runId), country_id: catalog.c1Id, level_id: catalog.masId, created_by: emp1Id, assigned_to: emp1Id,
    }).select("id").single();
    studentId = stu!.id;
    savedFormPath = formPath();
  });

  afterAll(async () => {
    if (savedFormPath) {
      assertNoDbError("16c.savedForms", (await admin.from("student_saved_forms").delete().eq("student_id", studentId!)).error);
      assertNoDbError("16c.storageForms", (await admin.storage.from("student-files").remove([savedFormPath])).error);
    }
    if (tplId) assertNoDbError("16c.tpl", (await admin.from("pdf_form_templates").delete().eq("id", tplId)).error);
    await admin.storage.from("pdf-templates").remove([tplPath]);
    if (studentId) {
      assertNoDbError("16c.id", (await admin.from("student_identity").delete().eq("student_id", studentId)).error);
      assertNoDbError("16c.stu", (await admin.from("students").delete().eq("id", studentId)).error);
    }
    if (catalog) {
      assertNoDbError("16c.reqs", (await admin.from("requirements").delete().in("country_id", catalog.countryIds)).error);
      assertNoDbError("16c.dt", (await admin.from("document_types").delete().in("id", catalog.docTypeIds)).error);
      assertNoDbError("16c.lvl", (await admin.from("levels").delete().in("id", catalog.levelIds)).error);
      assertNoDbError("16c.cnt", (await admin.from("countries").delete().in("id", catalog.countryIds)).error);
    }
    const ids = [emp1Id, emp2Id, disId].filter((v): v is string => Boolean(v));
    if (ids.length) assertNoDbError("16c.profs", (await admin.from("profiles").delete().in("id", ids)).error);
    for (const id of ids) assertNoDbError("16c.auth", (await admin.auth.admin.deleteUser(id)).error);
  });

  it("enforces owner/admin write rules, disabled denial, masked identity audit, and template hash uniqueness", async () => {
    const [emp1, emp2, dis] = await Promise.all([signIn(emp1Email, password), signIn(emp2Email, password), signIn(disEmail, password)]);
    const secretCin = `CIN${runId}`;

    // Owner writes student_identity; audit log MUST mask the CIN value
    const { error: insErr } = await emp1.from("student_identity").insert({ student_id: studentId!, national_id_number: secretCin, birth_place: "Tunis", ai_consent_on: "2026-12-24" });
    expect(insErr).toBeNull();
    const { data: logs } = await admin.from("activity_log").select("action, changes").eq("student_id", studentId!).eq("action", "identity_updated");
    expect((logs ?? []).length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toContain(secretCin);
    expect(JSON.stringify(logs)).toContain("***");

    // Other employee can read but cannot update; disabled employee sees nothing
    expect((await emp2.from("student_identity").select("student_id").eq("student_id", studentId!)).data).toHaveLength(1);
    expect((await emp2.from("student_identity").update({ birth_place: "Hack" }).eq("student_id", studentId!).select("student_id")).data).toHaveLength(0);
    expect((await dis.from("student_identity").select("student_id").eq("student_id", studentId!)).data).toHaveLength(0);

    // Template library: unique file_hash prevents duplicates; disabled employee denied
    const { data: tpl, error: tErr } = await emp1.from("pdf_form_templates").insert({
      name: makeTestTag("form_16c", runId), storage_path: tplPath, file_hash: fakeHash, form_type: "flat", page_count: 1, file_size: 1200, mapping: [], created_by: emp1Id,
    }).select("id").single();
    expect(tErr).toBeNull();
    tplId = tpl!.id;
    const { error: dupErr } = await emp1.from("pdf_form_templates").insert({
      name: makeTestTag("dup_16c", runId), storage_path: `pdf-templates/${crypto.randomUUID()}.pdf`, file_hash: fakeHash, form_type: "flat", page_count: 1, file_size: 1200, mapping: [], created_by: emp1Id,
    });
    expect(dupErr).not.toBeNull();
    expect((await dis.from("pdf_form_templates").select("id").eq("id", tplId)).data).toHaveLength(0);

    // Saved form Storage policy: owner can upload {student_id}/forms/{uuid}.pdf; emp2 & disabled blocked
    const tinyPdf = new Uint8Array(Buffer.from("%PDF-1.4\n%%EOF\n"));
    expect((await emp1.storage.from("student-files").upload(savedFormPath!, tinyPdf, { contentType: "application/pdf" })).error).toBeNull();
    expect((await emp2.storage.from("student-files").upload(formPath(), tinyPdf, { contentType: "application/pdf" })).error).not.toBeNull();
    expect((await dis.storage.from("student-files").upload(formPath(), tinyPdf, { contentType: "application/pdf" })).error).not.toBeNull();
  });
});
