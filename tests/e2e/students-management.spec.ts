import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { addMonthsToIsoDate, getTodayInTunis } from "../../src/features/students/passport-expiry";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createUser(opts: {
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

test.describe("Module 7: student management", () => {
  test("employee creates student with duplicate & passport alerts, another employee is read-only, and admin inspects history and deletes permanently", async ({
    browser,
  }) => {
    const runId = Date.now();
    const emp1Email = `e2e-stu-emp1-${runId}@example.com`;
    const emp2Email = `e2e-stu-emp2-${runId}@example.com`;
    const adminEmail = `e2e-stu-adm-${runId}@example.com`;
    const password = `StuPass!${crypto.randomBytes(6).toString("hex")}`;
    const passportNo = `TN${runId}`;
    const expiringDate = addMonthsToIsoDate(getTodayInTunis(), 2);
    const adminService = createServiceClient();

    const [emp1Id, emp2Id, adminId] = await Promise.all([
      createUser({ email: emp1Email, password, fullName: "Emp One M7", role: "employee" }),
      createUser({ email: emp2Email, password, fullName: "Emp Two M7", role: "employee" }),
      createUser({ email: adminEmail, password, fullName: "Admin M7", role: "admin" }),
    ]);

    const createdStudentIds: string[] = [];
    const emp1Ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const emp2Ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      // 1. Employee 1 logs in and creates a student
      const page1 = await emp1Ctx.newPage();
      await page1.goto("/fr/login");
      await page1.getByLabel(/Adresse e-mail/i).fill(emp1Email);
      await page1.getByLabel(/Mot de passe/i).fill(password);
      await page1.getByRole("button", { name: /Se connecter/i }).click();
      await page1.waitForURL("**/fr/dashboard");

      await page1.getByRole("link", { name: "Étudiants", exact: true }).first().click();
      await page1.waitForURL("**/fr/students");

      await page1.getByRole("link", { name: /Ajouter un étudiant/i }).first().click();
      await page1.waitForURL("**/fr/students/new");

      await page1.getByLabel(/Prénom/i).fill("Nour");
      await page1.getByLabel(/^Nom\b/i).first().fill(`M7${runId}`);
      await page1.getByLabel(/Nom en arabe/i).fill("نور التونسية");
      await page1.getByLabel(/Téléphone/i).fill("22987654");
      await page1.getByLabel(/E-mail personnel/i).fill(`nour.${runId}@example.com`);
      await page1.getByLabel(/Numéro de passeport/i).fill(passportNo);
      await page1.locator("#student-passport-expiry").click();
      await page1.locator('input[type="date"]').fill(expiringDate);
      await page1.keyboard.press("Escape");

      await page1.locator("#student-country").click();
      await page1.getByPlaceholder(/Filtrer/i).fill("France");
      await page1.getByRole("option", { name: "France" }).first().click();

      await page1.locator("#student-level").click();
      await page1.getByRole("option", { name: "Master" }).first().click();

      await page1.getByRole("button", { name: "Enregistrer", exact: true }).click();
      await page1.waitForURL(/\/fr\/students\/[0-9a-f-]+$/);
      const student1Id = page1.url().split("/").pop() ?? "";
      createdStudentIds.push(student1Id);

      await expect(page1.getByText(/Passeport expire dans moins de 6 mois/i).filter({ visible: true })).toBeVisible();
      await expect(page1.getByRole("heading", { name: "Diplôme de Licence" })).toBeVisible();

      // Verify in "Mes étudiants" and filtered by sidebar country France
      await page1.goto("/fr/students?tab=mine");
      await expect(page1.getByText(`Nour M7${runId}`).filter({ visible: true }).first()).toBeVisible();

      await page1.locator("aside").getByRole("link", { name: "France" }).click();
      await page1.waitForURL("**/fr/students?country=fr");
      await expect(page1.getByText(`Nour M7${runId}`).filter({ visible: true }).first()).toBeVisible();

      // Duplicate warning check for same passport number
      await page1.goto("/fr/students/new");
      await page1.getByLabel(/Prénom/i).fill("Duplicate");
      await page1.getByLabel(/^Nom\b/i).first().fill("Check");
      await page1.getByLabel(/Numéro de passeport/i).fill(passportNo);
      await page1.getByRole("button", { name: "Enregistrer", exact: true }).click();
      await expect(page1.locator('[data-slot="duplicate-warning"]')).toBeVisible();
      await expect(page1.getByText(/Même numéro de passeport/i).filter({ visible: true })).toBeVisible();

      // 2. Employee 2 sees student in All as read-only and is denied on /edit
      const page2 = await emp2Ctx.newPage();
      await page2.goto("/fr/login");
      await page2.getByLabel(/Adresse e-mail/i).fill(emp2Email);
      await page2.getByLabel(/Mot de passe/i).fill(password);
      await page2.getByRole("button", { name: /Se connecter/i }).click();
      await page2.waitForURL("**/fr/dashboard");

      await page2.goto(`/fr/students/${student1Id}`);
      await expect(
        page2.locator("#main-content").getByText(/Lecture seule : ce dossier est assigné à un autre employé/i).filter({ visible: true }),
      ).toBeVisible();
      await expect(page2.getByRole("link", { name: "Modifier" })).toHaveCount(0);

      await page2.goto(`/fr/students/${student1Id}/edit`);
      await expect(page2.getByText(/Accès refusé/i).filter({ visible: true })).toBeVisible();

      // 3. Admin views History tab and deletes permanently with typed confirmation
      const adminPage = await adminCtx.newPage();
      await adminPage.goto("/fr/login");
      await adminPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await adminPage.getByLabel(/Mot de passe/i).fill(password);
      await adminPage.getByRole("button", { name: /Se connecter/i }).click();
      await adminPage.waitForURL("**/fr/dashboard");

      await adminPage.goto(`/fr/students/${student1Id}?tab=history`);
      await expect(adminPage.getByText(/a inscrit/i).filter({ visible: true }).first()).toBeVisible();

      await adminPage.getByRole("button", { name: /Supprimer définitivement/i }).click();
      const delDialog = adminPage.getByRole("dialog");
      await delDialog.getByRole("textbox").fill(`Nour M7${runId}`);
      await delDialog.getByRole("button", { name: /Supprimer définitivement/i }).click();
      await adminPage.waitForURL("**/fr/students");
    } finally {
      if (createdStudentIds.length > 0) {
        await adminService.from("students").delete().in("id", createdStudentIds);
      }
      await adminService.auth.admin.deleteUser(emp1Id);
      await adminService.auth.admin.deleteUser(emp2Id);
      await adminService.auth.admin.deleteUser(adminId);
      await emp1Ctx.close();
      await emp2Ctx.close();
      await adminCtx.close();
    }
  });
});
