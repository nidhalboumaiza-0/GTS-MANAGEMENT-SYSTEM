import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createStaffUser(opts: {
  email: string;
  password: string;
  fullName: string;
  role: "admin" | "employee";
}) {
  const adminService = createServiceClient();
  const { data, error } = await adminService.auth.admin.createUser({
    email: opts.email,
    password: opts.password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(error?.message ?? "createUser failed");

  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: opts.fullName,
    role: opts.role,
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(profErr.message);
  }
  return data.user.id;
}

test.describe("Module 11: student application email password E2E", () => {
  test("active employee sets, reveals, copies password in 1 click, and admin sees audit log without secret", async ({
    browser,
  }) => {
    const runId = Date.now();
    const adminEmail = `e2e-m11-adm-${runId}@example.com`;
    const emp1Email = `e2e-m11-emp1-${runId}@example.com`;
    const emp2Email = `e2e-m11-emp2-${runId}@example.com`;
    const staffPassword = `M11Staff!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    const createdStudentIds: string[] = [];

    const [adminId, emp1Id, emp2Id, franceRes, masterRes] = await Promise.all([
      createStaffUser({ email: adminEmail, password: staffPassword, fullName: `Admin M11 ${runId}`, role: "admin" }),
      createStaffUser({ email: emp1Email, password: staffPassword, fullName: `Emp1 M11 ${runId}`, role: "employee" }),
      createStaffUser({ email: emp2Email, password: staffPassword, fullName: `Emp2 M11 ${runId}`, role: "employee" }),
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "master").single(),
    ]);

    const { data: student } = await adminService
      .from("students")
      .insert({
        first_name: "Salma",
        last_name: `Mod11${runId}`,
        country_id: franceRes.data!.id,
        level_id: masterRes.data!.id,
        created_by: emp1Id,
        assigned_to: emp1Id,
      })
      .select("id")
      .single();
    createdStudentIds.push(student!.id);

    const appEmail = `salma.apply.${runId}@example.com`;
    const appSecret1 = `AppSecret!${runId}#A`;
    const appSecret2 = `AppSecret!${runId}#B`;

    const empCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      // 1. Another active employee (emp2) opens emp1's student directly on the Application tab
      const empPage = await empCtx.newPage();
      await empPage.goto("/fr/login");
      await empPage.getByLabel(/Adresse e-mail/i).fill(emp2Email);
      await empPage.getByLabel(/Mot de passe/i).fill(staffPassword);
      await empPage.getByRole("button", { name: /Se connecter/i }).click();
      await empPage.waitForURL("**/fr/dashboard");

      await empPage.goto(`/fr/students/${student!.id}`);
      await expect(empPage.getByRole("heading", { name: "E-mail de candidature", exact: true })).toBeVisible();

      // 2. Set email and password
      await empPage.getByRole("button", { name: "Définir", exact: true }).click();
      const setDialog = empPage.getByRole("dialog");
      await setDialog.getByLabel(/E-mail de candidature/i).fill(appEmail);
      await setDialog.getByLabel(/^Mot de passe/i).fill(appSecret1);
      await setDialog.getByRole("button", { name: "Enregistrer", exact: true }).click();

      const pwDisplay = empPage.getByTestId("application-email-password-value");
      await expect(pwDisplay).toHaveText("••••••••••••");

      // 3. One-click eye reveal shows the password
      await empPage.getByRole("button", { name: "Afficher le mot de passe" }).click();
      await expect(pwDisplay).toHaveText(appSecret1);

      // 4. Copy email and copy password
      await empPage.getByRole("button", { name: "Copier l'e-mail de candidature" }).click();
      expect(await empPage.evaluate(() => navigator.clipboard.readText())).toBe(appEmail);

      await empPage.getByRole("button", { name: "Copier le mot de passe de candidature" }).click();
      expect(await empPage.evaluate(() => navigator.clipboard.readText())).toBe(appSecret1);

      // 5. Change password -> masked again -> reveal updated password
      await empPage.getByRole("button", { name: "Modifier", exact: true }).click();
      const editDialog = empPage.getByRole("dialog");
      await editDialog.getByLabel(/^Mot de passe/i).fill(appSecret2);
      await editDialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
      await expect(pwDisplay).toHaveText("••••••••••••");

      await empPage.getByRole("button", { name: "Afficher le mot de passe" }).click();
      await expect(pwDisplay).toHaveText(appSecret2);

      // 6. Admin verifies activity log entries without exposing plaintext passwords
      const adminPage = await adminCtx.newPage();
      await adminPage.goto("/fr/login");
      await adminPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await adminPage.getByLabel(/Mot de passe/i).fill(staffPassword);
      await adminPage.getByRole("button", { name: /Se connecter/i }).click();
      await adminPage.waitForURL("**/fr/dashboard");

      await adminPage.goto(`/fr/students/${student!.id}?tab=history`);
      const historyPanel = adminPage.locator("#main-content [role='tabpanel']:visible").first();
      await expect(historyPanel.getByText(/a défini le mot de passe e-mail de candidature/i).filter({ visible: true })).toBeVisible();
      await expect(historyPanel.getByText(/a consulté le mot de passe e-mail de candidature/i).filter({ visible: true }).first()).toBeVisible();
      await expect(historyPanel.getByText(/a modifié le mot de passe e-mail de candidature/i).filter({ visible: true })).toBeVisible();

      const historyText = await historyPanel.innerText();
      expect(historyText).not.toContain(appSecret1);
      expect(historyText).not.toContain(appSecret2);
    } finally {
      await empCtx.close();
      await adminCtx.close();
      if (createdStudentIds.length > 0) {
        await adminService.from("students").delete().in("id", createdStudentIds);
      }
      await adminService.auth.admin.deleteUser(emp1Id);
      await adminService.auth.admin.deleteUser(emp2Id);
      await adminService.auth.admin.deleteUser(adminId);
    }
  });
});
