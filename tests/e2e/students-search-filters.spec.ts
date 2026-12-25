import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

test.describe("Module 9: search, combined filters, monthly groups, and top-bar global search", () => {
  test("filters Switzerland + January 2027 + Master across reload and finds Seif via '/', Latin, Arabic, phone, and masked passport", async ({
    browser,
  }) => {
    const runId = Date.now();
    const empEmail = `e2e-m9-emp-${runId}@example.com`;
    const password = `M9Pass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    const createdStudentIds: string[] = [];
    const suffix = String(runId).slice(-4);
    const fullPassport = `TN88${suffix}`;
    const phoneDigitsQuery = `2977${suffix}`;

    const { data: userRes } = await adminService.auth.admin.createUser({
      email: empEmail,
      password,
      email_confirm: true,
    });
    const empId = userRes.user!.id;
    await adminService.from("profiles").insert({
      id: empId,
      full_name: "Module 9 Emp",
      role: "employee",
      is_active: true,
      must_change_password: false,
    });

    const [swissRes, franceRes, masterRes, licenceRes] = await Promise.all([
      adminService.from("countries").select("id").eq("code", "ch").single(),
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "master").single(),
      adminService.from("levels").select("id").eq("code", "licence").single(),
    ]);

    const { data: seif } = await adminService
      .from("students")
      .insert({
        first_name: "Seïf",
        last_name: `Mod9${runId}`,
        name_ar: "سيف بن علي",
        phone: `+216 29 77${suffix}`,
        passport_number: fullPassport,
        country_id: swissRes.data!.id,
        level_id: masterRes.data!.id,
        registered_on: "2027-01-18",
        created_by: empId,
        assigned_to: empId,
      })
      .select("id")
      .single();
    createdStudentIds.push(seif!.id);

    const { data: camille } = await adminService
      .from("students")
      .insert({
        first_name: "Camille",
        last_name: `Distract${runId}`,
        country_id: franceRes.data!.id,
        level_id: licenceRes.data!.id,
        registered_on: "2026-11-05",
        created_by: empId,
        assigned_to: empId,
      })
      .select("id")
      .single();
    createdStudentIds.push(camille!.id);

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await page.getByLabel(/Mot de passe/i).fill(password);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.getByRole("link", { name: "Étudiants", exact: true }).first().click();
      await page.waitForURL("**/fr/students");

      // Select Switzerland + 2027 + January + Master
      await page.locator("#filter-country").click();
      await page.getByRole("option", { name: /Suisse/i }).click();
      await page.waitForURL(/country=ch/);

      await page.locator("#filter-year").click();
      await page.getByRole("option", { name: "2027", exact: true }).click();
      await page.waitForURL(/year=2027/);

      await page.locator("#filter-month").click();
      await page.getByRole("option", { name: /janvier/i }).click();
      await page.waitForURL(/month=1/);

      await page.locator("#filter-level").click();
      await page.getByRole("option", { name: /Master/i }).click();
      await page.waitForURL(/level=master/);

      await expect(page.getByRole("heading", { name: /janvier 2027/i })).toBeVisible();
      await expect(page.getByText(`Seïf Mod9${runId}`).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText(`Camille Distract${runId}`)).toHaveCount(0);
      await expect(page.getByRole("button", { name: /Retirer le filtre Pays/i })).toBeVisible();

      // Reload preserves filters and list
      await page.reload();
      await expect(page).toHaveURL(/country=ch.*year=2027.*month=1.*level=master/);
      await expect(page.getByText(`Seïf Mod9${runId}`).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText(`Camille Distract${runId}`)).toHaveCount(0);

      // Clear all filters restores other months/countries
      await page.getByRole("link", { name: /Tout effacer/i }).first().click();
      await page.waitForURL(/\/fr\/students$/);
      await expect(page.getByText(`Camille Distract${runId}`).filter({ visible: true }).first()).toBeVisible();

      // Test "/" global search shortcut + sei / سيف / seïf / phone digits / passport masked
      await page.locator("h1").filter({ visible: true }).click();
      await page.keyboard.press("/");
      const globalSearch = page.getByRole("combobox", { name: /Recherche globale/i });
      await expect(globalSearch).toBeFocused();

      const listbox = page.getByRole("listbox", { name: /Recherche globale/i });
      for (const q of ["sei", "سيف", "seïf", phoneDigitsQuery]) {
        await globalSearch.fill(q);
        await expect(listbox.getByText(`Seïf Mod9${runId}`).filter({ visible: true }).first()).toBeVisible({ timeout: 8000 });
      }

      await globalSearch.fill(fullPassport);
      await expect(listbox.getByText(`Seïf Mod9${runId}`).filter({ visible: true }).first()).toBeVisible({ timeout: 8000 });
      await expect(listbox.getByText(`••••${suffix.slice(-2)}`).filter({ visible: true })).toBeVisible();
      await expect(listbox.getByText(fullPassport)).toHaveCount(0);
    } finally {
      await ctx.close();
      if (createdStudentIds.length) await adminService.from("students").delete().in("id", createdStudentIds);
      await adminService.from("profiles").delete().eq("id", empId);
      await adminService.auth.admin.deleteUser(empId);
    }
  });
});
