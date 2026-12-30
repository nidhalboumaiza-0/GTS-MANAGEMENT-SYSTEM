import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createE2EUser(opts: {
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
  if (error || !data.user) {
    throw new Error(`Failed creating E2E user: ${error?.message}`);
  }
  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: opts.fullName,
    role: opts.role,
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(`Failed creating E2E profile: ${profErr.message}`);
  }
  return data.user.id;
}

test.describe("Module 6: agency configuration & country flags", () => {
  test("admin adds a country via ISO picker, checks flags across fr/ar and 360px, configures matrix/settings, and employee is denied", async ({
    browser,
  }) => {
    const runId = Date.now();
    const adminEmail = `e2e-cfg-admin-${runId}@example.com`;
    const empEmail = `e2e-cfg-emp-${runId}@example.com`;
    const password = `CfgPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    await adminService.from("countries").delete().eq("code", "ca");

    const adminId = await createE2EUser({
      email: adminEmail,
      password,
      fullName: "Config Admin E2E",
      role: "admin",
    });
    const empId = await createE2EUser({
      email: empEmail,
      password,
      fullName: "Config Emp E2E",
      role: "employee",
    });

    const adminContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const empContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });

    try {
      // 1. Employee cannot open /fr/config (403 forbidden) and hits translated 404 on unknown route
      const empPage = await empContext.newPage();
      await empPage.goto("/fr/login");
      await empPage.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await empPage.getByLabel(/Mot de passe/i).fill(password);
      await empPage.getByRole("button", { name: /Se connecter/i }).click();
      await empPage.waitForURL("**/fr/dashboard");

      await empPage.goto("/fr/config");
      await expect(empPage.getByText(/Accès refusé/i).filter({ visible: true })).toBeVisible();

      await empPage.goto("/fr/nonexistent-route-module6");
      await expect(empPage.getByText(/Page introuvable/i).filter({ visible: true })).toBeVisible();

      // 2. Admin signs in and manages countries
      const page = await adminContext.newPage();
      await page.goto("/fr/login");
      await page.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await page.getByLabel(/Mot de passe/i).fill(password);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.getByRole("link", { name: /Configuration/i }).first().click();
      await page.waitForURL("**/fr/config");

      // Flags visible for seeded countries (Germany & Portugal)
      await expect(page.locator('[data-slot="country-flag"][data-country-code="de"] svg').first()).toBeVisible();
      await expect(page.locator('[data-slot="country-flag"][data-country-code="pt"] svg').first()).toBeVisible();

      // Add a country via ISO search + 1 click (Canada)
      await page.getByRole("button", { name: /Ajouter un pays/i }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("combobox").click();
      await page.getByPlaceholder(/Filtrer par nom de pays/i).fill("Canada");
      await page.getByRole("option", { name: "Canada" }).first().click();
      await dialog.getByRole("button", { name: /Ajouter le pays/i }).click();

      await expect(page.locator('table [data-slot="country-flag"][data-country-code="ca"] svg').first()).toBeVisible();

      // Verify English locale renders localized names + flags
      await page.goto("/en/config/countries");
      await expect(page.getByText("Germany").filter({ visible: true }).first()).toBeVisible();
      await expect(page.locator('table [data-slot="country-flag"][data-country-code="de"] svg').first()).toBeVisible();

      // Verify Arabic RTL + 360px mobile layout on /ar/config/countries
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto("/ar/config/countries");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.locator('main ul [data-slot="country-flag"][data-country-code="de"] svg').first()).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasOverflow).toBe(false);

      // Verify levels, requirements matrix, and settings tabs in desktop French
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto("/fr/config/levels");
      await expect(page.getByText("Ingénieur").filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText("Doctorat").filter({ visible: true }).first()).toBeVisible();

      await page.goto("/fr/config/requirements");
      await expect(page.getByRole("heading", { name: "Documents demandés", exact: true })).toBeVisible();
      await expect(page.getByRole("tab", { name: /Candidature/i })).toBeVisible();
      await expect(page.getByRole("tab", { name: /Visa/i })).toBeVisible();
      await expect(page.getByRole("tab", { name: /Bourses/i })).toBeVisible();
      await expect(page.getByRole("tab", { name: /Types de documents/i })).toBeVisible();

      await page.goto("/fr/config/settings");
      await expect(page.getByLabel(/Alerte expiration passeport/i)).toHaveValue("6");
    } finally {
      await adminService.from("countries").delete().eq("code", "ca");
      await adminService.auth.admin.deleteUser(adminId);
      await adminService.auth.admin.deleteUser(empId);
      await adminContext.close();
      await empContext.close();
    }
  });
});
