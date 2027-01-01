import { type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import type { Database } from "../../src/lib/supabase/database.types";
import { createServiceClient } from "./helpers/staff-audit-setup";

test.describe("Module 20B: Training centres Explorer E2E", () => {
  const runId = Date.now();
  const empEmail = `e2e-m20b-emp-${runId}@example.com`;
  const admEmail = `e2e-m20b-adm-${runId}@example.com`;
  const password = `Safe!${runId}Pass9`;
  const createdName = `zz_E2E_Centre_${runId}`;
  const updatedName = `zz_E2E_Centre_Edited_${runId}`;

  let adminService: SupabaseClient<Database>;
  let empId = "";
  let admId = "";
  let createdCentreId = "";

  test.beforeAll(async () => {
    adminService = createServiceClient();
    const [eUser, aUser] = await Promise.all([
      adminService.auth.admin.createUser({ email: empEmail, password, email_confirm: true }),
      adminService.auth.admin.createUser({ email: admEmail, password, email_confirm: true }),
    ]);
    if (!eUser.data.user || !aUser.data.user) throw new Error("Failed creating E2E staff users");
    empId = eUser.data.user.id;
    admId = aUser.data.user.id;
    await adminService.from("profiles").insert([
      { id: empId, full_name: `E2E M20B Emp ${runId}`, role: "employee", is_active: true, must_change_password: false },
      { id: admId, full_name: `E2E M20B Adm ${runId}`, role: "admin", is_active: true, must_change_password: false },
    ]);
  });

  test.afterAll(async () => {
    if (createdCentreId) {
      await adminService.from("universities").delete().eq("id", createdCentreId);
    } else {
      await adminService.from("universities").delete().in("name", [createdName, updatedName]);
    }
    if (empId) {
      await adminService.from("university_favourites").delete().eq("user_id", empId);
      await adminService.from("profiles").delete().eq("id", empId);
      await adminService.auth.admin.deleteUser(empId);
    }
    if (admId) {
      await adminService.from("profiles").delete().eq("id", admId);
      await adminService.auth.admin.deleteUser(admId);
    }
  });

  test("employee browses country, filters visa possible, opens centre, favourites, and goes back", async ({ page }) => {
    await page.goto("/fr/login");
    await page.locator('input[type="email"]').fill(empEmail);
    await page.locator('input[type="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL("**/fr/dashboard", { timeout: 20000 });

    await page.goto("/fr/training-centres");
    await expect(page.getByRole("heading", { name: "Centres de formation" })).toBeVisible();
    await expect(page.getByText("243")).toBeVisible();

    await page.locator("main").getByRole("link", { name: /France/i }).first().click();
    await page.waitForURL("**/fr/training-centres/country/fr**");

    await page.getByLabel("Visa étudiant").click();
    await page.getByRole("option", { name: "Visa étudiant possible" }).click();
    await page.waitForURL("**visa=yes**");

    await page.getByRole("link", { name: "Ouvrir" }).first().click();
    await page.waitForURL("**/fr/training-centres/**");
    await expect(page.getByText("Source en anglais")).toBeVisible();

    const favBtn = page.getByRole("button", { name: /favoris/i }).first();
    await favBtn.click();
    await expect(favBtn).toHaveAttribute("aria-pressed", "true");

    await page.goBack();
    await page.waitForURL("**visa=yes**");
    expect(page.url()).toContain("visa=yes");
  });

  test("admin creates, edits, and deactivates a training centre", async ({ page }) => {
    await page.goto("/fr/login");
    await page.locator('input[type="email"]').fill(admEmail);
    await page.locator('input[type="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL("**/fr/dashboard", { timeout: 20000 });

    await page.goto("/fr/training-centres/new");
    await page.getByLabel("Ex. Institut Technique de Lyon", { exact: true }).fill(createdName);
    await page.getByLabel("Ex. Lyon", { exact: true }).fill("Tunis");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await page.waitForURL(/\/fr\/training-centres\/[0-9a-f-]{36}$/, { timeout: 20000 });
    createdCentreId = page.url().split("/").pop() ?? "";
    await expect(page.getByRole("heading", { name: createdName })).toBeVisible();

    await page.getByRole("link", { name: "Modifier" }).click();
    await page.waitForURL(`**/fr/training-centres/${createdCentreId}/edit`);
    await page.getByLabel("Ex. Institut Technique de Lyon", { exact: true }).fill(updatedName);
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await page.waitForURL(new RegExp(`/fr/training-centres/${createdCentreId}$`));
    await expect(page.getByRole("heading", { name: updatedName })).toBeVisible();

    await page.getByRole("button", { name: "Désactiver" }).click();
    await expect(page.getByText("Inactif")).toBeVisible();
  });
});
