import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createTempUser(email: string, password: string, fullName: string, role: "admin" | "employee") {
  const adminService = createServiceClient();
  const { data, error } = await adminService.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`Failed creating E2E ${role}: ${error?.message}`);
  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: fullName,
    role,
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(`Failed creating profile: ${profErr.message}`);
  }
  return data.user.id;
}

test.describe("Module 15B: AI university contacts + Undo and Catalog updates Accept", () => {
  test("displays AI contact on university page, undoes it, and lets admin accept a fee suggestion to update program fee", async ({ browser }) => {
    const runId = Date.now();
    const adminEmail = `e2e-mod15b-admin-${runId}@example.com`;
    const empEmail = `e2e-mod15b-emp-${runId}@example.com`;
    const password = `Mod15bPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();

    const [{ data: country }, { data: level }] = await Promise.all([
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "master").single(),
    ]);

    let adminId: string | null = null;
    let empId: string | null = null;
    let studentId: string | null = null;
    let uniId: string | null = null;
    let suggestionId: string | null = null;
    const emailIds: string[] = [];

    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const empCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      adminId = await createTempUser(adminEmail, password, "Mod15B Admin", "admin");
      empId = await createTempUser(empEmail, password, "Mod15B Emp", "employee");

      const { data: stu } = await adminService.from("students").insert({
        first_name: "Sami",
        last_name: `Mod15b_${runId}`,
        country_id: country!.id,
        level_id: level!.id,
        created_by: empId,
        assigned_to: empId,
      }).select("id").single();
      studentId = stu!.id;

      const uniName = `zz_test_institut_${runId}`;
      const progName = `zz_test_prog_ia_${runId}`;
      const { data: uni } = await adminService.from("universities").insert({ name: uniName, country_id: country!.id, is_active: true }).select("id").single();
      uniId = uni!.id;

      const { data: prog } = await adminService.from("university_programs").insert({
        university_id: uniId,
        name: progName,
        is_free: false,
        fee_amount: null,
        fee_currency: null,
        is_active: true,
      }).select("id").single();

      const { data: em1 } = await adminService.from("emails").insert({
        message_id: `<e2e-15b-1-${runId}@example.com>`,
        student_id: studentId,
        sender: `admissions@institut-${runId}.fr`,
        received_at: new Date().toISOString(),
        subject: "Admissions contact",
        body_text: "Contact our office",
      }).select("id").single();
      emailIds.push(em1!.id);

      const contactEmail = `admissions@institut-${runId}.fr`;
      const { data: contact } = await adminService.from("university_contacts").insert({
        university_id: uniId,
        office: "International Admissions",
        person_name: "Mme Nadia",
        email: contactEmail,
        phone: "+33 1 55 00 11 22",
        email_domain: `institut-${runId}.fr`,
        source_email_id: em1!.id,
        created_by_ai: true,
      }).select("id").single();

      await adminService.from("email_ai_changes").insert({
        email_id: em1!.id,
        student_id: studentId,
        entity: "university_contacts",
        entity_id: contact!.id,
        field: "created",
        before_value: null,
        after_value: { email: contactEmail },
        confidence: 0.94,
        model: "fake/haiku",
        applied_by: "ai",
      });

      const { data: sugg } = await adminService.from("catalog_suggestions").insert({
        entity_type: "program",
        entity_id: prog!.id,
        field: "fee",
        old_value: null,
        new_value: { amount: 15000, currency: "EUR", is_free: false },
        status: "pending",
        times_seen: 1,
        source_email_ids: [em1!.id],
      }).select("id").single();
      suggestionId = sugg!.id;

      // 1. Admin logs in, opens university page, checks Contacts card & AI badge, clicks Undo
      const adminPage = await adminCtx.newPage();
      await adminPage.goto("/fr/login");
      await adminPage.getByLabel("Adresse e-mail").fill(adminEmail);
      await adminPage.getByLabel("Mot de passe").fill(password);
      await adminPage.getByRole("button", { name: "Se connecter" }).click();
      await adminPage.waitForURL("**/fr/dashboard");

      await adminPage.goto(`/fr/universities/${uniId}`);
      await expect(adminPage.getByText(contactEmail).filter({ visible: true })).toBeVisible();
      await expect(adminPage.getByText("International Admissions").filter({ visible: true })).toBeVisible();

      const contactSection = adminPage.locator("div.rounded-card").filter({ hasText: contactEmail }).first();
      await contactSection.getByRole("button", { name: "Annuler" }).click();
      await expect(adminPage.getByText("Ajout IA annulé.", { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(adminPage.getByText(contactEmail)).toHaveCount(0);

      // 2. Navigate to /fr/catalog/updates, accept fee suggestion, check updated program fee on university page
      await adminPage.goto("/fr/catalog/updates");
      await expect(adminPage.getByText(`${uniName} — ${progName}`).filter({ visible: true })).toBeVisible();
      const card = adminPage.locator('[data-slot="card"]').filter({ hasText: progName }).first();
      await card.getByRole("button", { name: "Accepter" }).click();
      await expect(adminPage.getByText("Mise à jour appliquée au catalogue.", { exact: true }).filter({ visible: true })).toBeVisible();

      await adminPage.goto(`/fr/universities/${uniId}`);
      await adminPage.getByRole("tab", { name: /Programmes/i }).click();
      await expect(adminPage.getByText(/150,00/).filter({ visible: true })).toBeVisible();

      // 3. Employee sees /catalog/updates read-only (no Accept button) & /ar/catalog/updates works cleanly in RTL
      const empPage = await empCtx.newPage();
      await empPage.goto("/fr/login");
      await empPage.getByLabel("Adresse e-mail").fill(empEmail);
      await empPage.getByLabel("Mot de passe").fill(password);
      await empPage.getByRole("button", { name: "Se connecter" }).click();
      await empPage.waitForURL("**/fr/dashboard");

      await empPage.goto("/ar/catalog/updates?status=all");
      await expect(empPage.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(empPage.getByRole("button", { name: /قبول|Accepter/ })).toHaveCount(0);
    } finally {
      await adminCtx.close();
      await empCtx.close();
      if (suggestionId) await adminService.from("catalog_suggestions").delete().eq("id", suggestionId);
      if (emailIds.length > 0) {
        await adminService.from("email_ai_changes").delete().in("email_id", emailIds);
        await adminService.from("emails").delete().in("id", emailIds);
      }
      if (studentId) await adminService.from("students").delete().eq("id", studentId);
      if (uniId) {
        await adminService.from("university_contacts").delete().eq("university_id", uniId);
        await adminService.from("university_programs").delete().eq("university_id", uniId);
        const delU = await adminService.from("universities").delete().eq("id", uniId);
        if (delU.error) throw new Error(delU.error.message);
      }
      if (adminId) await adminService.auth.admin.deleteUser(adminId);
      if (empId) await adminService.auth.admin.deleteUser(empId);
    }
  });
});
