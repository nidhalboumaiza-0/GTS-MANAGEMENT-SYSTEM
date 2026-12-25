import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createE2EEmployee(email: string, password: string, fullName: string) {
  const adminService = createServiceClient();
  const { data, error } = await adminService.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(error?.message ?? "createUser failed");
  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: fullName,
    role: "employee",
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(profErr.message);
  }
  return data.user.id;
}

test.describe("Module 8B: University Explorer", () => {
  test("employee browses Germany, filters Master + Computer Science, favourites, compares, reports, and cannot access admin import", async ({
    page,
  }) => {
    const runId = Date.now();
    const empEmail = `e2e-univ-emp-${runId}@example.com`;
    const password = `UnivPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    const empId = await createE2EEmployee(empEmail, password, `Explorer Emp ${runId}`);

    try {
      await page.goto("/fr/login");
      await page.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await page.getByLabel(/Mot de passe/i).fill(password);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard");

      // 1. Navigate via sidebar and check explorer home
      await page.getByRole("link", { name: "Universités", exact: true }).first().click();
      await page.waitForURL("**/fr/universities");
      await expect(page.getByRole("heading", { name: /Explorateur d'universités/i })).toBeVisible();

      // 2. Open Germany and filter Master + Computer Science
      await page.locator('a[href*="/universities/country/de"]').first().click();
      await page.waitForURL("**/fr/universities/country/de**");
      await page.getByRole("combobox", { name: /Niveau d'études/i }).click();
      await page.getByRole("option", { name: "Master" }).click();
      await page.waitForURL(/level=master/);

      await page.getByRole("combobox", { name: /Domaine d'études/i }).click();
      await page.getByRole("option", { name: /Informatique/i }).first().click();
      await page.waitForURL(/field=computer_science/);
      await expect(page.getByText(/établissement\(s\)/i).filter({ visible: true })).toBeVisible();

      // 3. Select 2 universities for comparison and compare side by side
      const compareButtons = page.getByRole("button", { name: "Comparer" });
      await compareButtons.nth(0).click();
      await compareButtons.nth(1).click();
      await page.getByRole("link", { name: /Comparer la sélection/i }).click();
      await page.waitForURL("**/fr/universities/compare?ids=**");
      await expect(page.locator("table")).toBeVisible();

      // 4. Open first university, favourite it, check Favourites page, and submit a report
      await page.locator('table th a[href*="/universities/"]').first().click();
      await page.waitForURL(/\/fr\/universities\/[0-9a-f-]+$/);
      await expect(page.getByText(/vérifiez toujours sur le site officiel/i).filter({ visible: true })).toBeVisible();

      await page.getByRole("button", { name: /Ajouter .* aux favoris/i }).click();
      await expect(page.getByRole("button", { name: /Retirer .* des favoris/i })).toBeVisible();

      await page.getByRole("button", { name: /Signaler une info obsolète/i }).click();
      await page.getByLabel(/Détails du signalement/i).fill(`Check deadline E2E ${runId}`);
      await page.getByRole("button", { name: /Envoyer le signalement/i }).click();
      await expect(page.getByText("Signalement envoyé", { exact: true }).filter({ visible: true })).toBeVisible();

      await page.goto("/fr/universities/favourites");
      await expect(page.locator('a[href*="/universities/"]').first()).toBeVisible();

      // 5. Employee cannot access admin import or reports pages
      await page.goto("/fr/universities/import");
      await expect(page.getByText(/Accès refusé/i).filter({ visible: true })).toBeVisible();
    } finally {
      await adminService.from("university_reports").delete().eq("reported_by", empId);
      await adminService.from("university_favourites").delete().eq("user_id", empId);
      await adminService.from("profiles").delete().eq("id", empId);
      await adminService.auth.admin.deleteUser(empId);
    }
  });
});
