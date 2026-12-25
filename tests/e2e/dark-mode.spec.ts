import crypto from "node:crypto";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const SHOTS_DIR = path.resolve(process.cwd(), "docs/reports/screenshots/module-10c");
const LIGHT_CANVAS_RGB = ["rgb(255, 255, 255)", "rgb(248, 250, 252)"];

async function assertNoHardCodedLightBackground(page: Page, scopeLabel: string) {
  const darkActive = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  expect(darkActive, `${scopeLabel}: html.dark missing`).toBe(true);

  const bodyBg = await page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);
  expect(LIGHT_CANVAS_RGB, `${scopeLabel}: body bg was ${bodyBg}`).not.toContain(bodyBg);

  const offenders = await page.evaluate((lightVals) => {
    const selectors = "main, aside, header, [data-slot='card'], table, [role='dialog'], [role='listbox']";
    const found: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(selectors)) {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      if (lightVals.includes(style.backgroundColor)) {
        found.push(`${el.tagName}.${el.className.toString().slice(0, 40)} -> ${style.backgroundColor}`);
      }
    }
    return found;
  }, LIGHT_CANVAS_RGB);
  expect(offenders, `${scopeLabel}: elements with hard-coded light background`).toEqual([]);
}

test.describe("Module 10C: dark mode, persistence, RTL & visual screenshots", () => {
  test("verifies system/light/dark modes, no-flash SSR, per-user profiles.theme persistence, fr & ar screens, and screenshots", async ({
    browser,
  }) => {
    const runId = Date.now();
    const adminEmail = `e2e-dm-adm-${runId}@example.com`;
    const password = `DmPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    const { data: adminRes } = await adminService.auth.admin.createUser({ email: adminEmail, password, email_confirm: true });
    const adminId = adminRes.user!.id;
    await adminService.from("profiles").insert({
      id: adminId,
      full_name: `Admin DM ${runId}`,
      role: "admin",
      is_active: true,
      must_change_password: false,
    });

    const [franceRes, licenceRes] = await Promise.all([
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "licence").single(),
    ]);

    const { data: student } = await adminService
      .from("students")
      .insert({
        first_name: "Yasmine",
        last_name: `Theme${runId}`,
        name_ar: "ياسمين التونسية",
        phone: "+216 20 889 900",
        country_id: franceRes.data!.id,
        level_id: licenceRes.data!.id,
        created_by: adminId,
        assigned_to: adminId,
      })
      .select("id")
      .single();

    const sysDarkCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "dark" });
    const lightCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "light" });
    const freshCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "light" });
    const phoneDarkCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });

    try {
      // 1. Light baseline login + dashboard screenshots
      const lightPage = await lightCtx.newPage();
      await lightPage.goto("/fr/login");
      await expect(lightPage.locator("html")).not.toHaveClass(/dark/);
      await lightPage.screenshot({ path: path.join(SHOTS_DIR, "login-light.png") });
      await lightPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await lightPage.getByLabel(/Mot de passe/i).fill(password);
      await lightPage.getByRole("button", { name: /Se connecter/i }).click();
      await lightPage.waitForURL("**/fr/dashboard");
      await lightPage.waitForTimeout(750);
      await lightPage.screenshot({ path: path.join(SHOTS_DIR, "dashboard-light.png") });

      // 2. System default respects prefers-color-scheme: dark on login (zero flash)
      const sysPage = await sysDarkCtx.newPage();
      await sysPage.goto("/fr/login");
      await assertNoHardCodedLightBackground(sysPage, "login (system dark)");
      await sysPage.screenshot({ path: path.join(SHOTS_DIR, "login-dark.png") });

      // Switch to explicit Dark mode via ThemeSwitcher after login
      await sysPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await sysPage.getByLabel(/Mot de passe/i).fill(password);
      await sysPage.getByRole("button", { name: /Se connecter/i }).click();
      await sysPage.waitForURL("**/fr/dashboard");

      await sysPage.getByRole("button", { name: /Thème/i }).click();
      await sysPage.getByRole("menuitemradio", { name: /Sombre/i }).click();
      await expect(sysPage.locator("html")).toHaveClass(/dark/);

      // Check dashboard, students list, student page, statistics, command palette in dark mode
      await sysPage.waitForTimeout(750);
      await assertNoHardCodedLightBackground(sysPage, "dashboard (fr dark)");
      await sysPage.screenshot({ path: path.join(SHOTS_DIR, "dashboard-dark.png") });

      await sysPage.goto("/fr/students");
      await assertNoHardCodedLightBackground(sysPage, "students list (fr dark)");
      await sysPage.screenshot({ path: path.join(SHOTS_DIR, "students-dark.png") });

      await sysPage.goto(`/fr/students/${student!.id}`);
      await assertNoHardCodedLightBackground(sysPage, "student detail (fr dark)");
      await sysPage.screenshot({ path: path.join(SHOTS_DIR, "student-detail-dark.png") });

      await sysPage.goto("/fr/statistics");
      await assertNoHardCodedLightBackground(sysPage, "statistics (fr dark)");
      await sysPage.screenshot({ path: path.join(SHOTS_DIR, "statistics-dark.png") });

      await sysPage.locator("h1").filter({ visible: true }).click();
      await sysPage.keyboard.press("/");
      const combobox = sysPage.getByRole("combobox", { name: /Recherche globale/i });
      await expect(combobox).toBeFocused();
      await combobox.fill(`Theme${runId}`);
      await expect(sysPage.getByRole("listbox", { name: /Recherche globale/i }).getByText(`Theme${runId}`).filter({ visible: true }).first()).toBeVisible();
      await assertNoHardCodedLightBackground(sysPage, "command palette (fr dark)");
      await sysPage.screenshot({ path: path.join(SHOTS_DIR, "palette-dark.png") });
      await sysPage.keyboard.press("Escape");

      // 3. Per-user persistence in profiles.theme follows user to a fresh device even if OS is light
      const freshPage = await freshCtx.newPage();
      await freshPage.goto("/fr/login");
      await freshPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await freshPage.getByLabel(/Mot de passe/i).fill(password);
      await freshPage.getByRole("button", { name: /Se connecter/i }).click();
      await freshPage.waitForURL("**/fr/dashboard");
      await assertNoHardCodedLightBackground(freshPage, "dashboard persisted dark (fresh device)");

      // Arabic RTL dark mode check + screenshot
      await freshPage.goto("/ar/dashboard");
      await expect(freshPage.locator("html")).toHaveAttribute("dir", "rtl");
      await freshPage.waitForTimeout(750);
      await assertNoHardCodedLightBackground(freshPage, "dashboard (ar rtl dark)");
      await freshPage.screenshot({ path: path.join(SHOTS_DIR, "arabic-rtl-dark.png") });

      // 4. Phone 390px user-menu segmented switch + zero horizontal overflow
      const phonePage = await phoneDarkCtx.newPage();
      await phonePage.goto("/fr/login");
      await phonePage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await phonePage.getByLabel(/Mot de passe/i).fill(password);
      await phonePage.getByRole("button", { name: /Se connecter/i }).click();
      await phonePage.waitForURL("**/fr/dashboard");
      await assertNoHardCodedLightBackground(phonePage, "phone dashboard dark");

      const overflowPhone = await phonePage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflowPhone).toBe(false);

      await phonePage.getByRole("button", { name: /Ouvrir le menu/i }).click();
      const drawer = phonePage.getByRole("dialog");
      await expect(drawer.getByRole("radio", { name: /Sombre/i })).toHaveAttribute("aria-checked", "true");
    } finally {
      await Promise.all([sysDarkCtx.close(), lightCtx.close(), freshCtx.close(), phoneDarkCtx.close()]);
      if (student?.id) await adminService.from("students").delete().eq("id", student.id);
      await adminService.from("profiles").delete().eq("id", adminId);
      await adminService.auth.admin.deleteUser(adminId);
    }
  });
});
