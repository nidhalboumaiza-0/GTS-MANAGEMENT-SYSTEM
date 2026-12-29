import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const SHOTS_DIR = path.resolve(process.cwd(), "test-results/screenshots/module-19");

test.describe("B7: Admin System Health page (/config/health)", () => {
  test("admin views health page in FR light, dark, and AR RTL 390px; employee cannot access", async ({ browser }) => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    const sb = createServiceClient();
    const runId = Date.now();
    const password = `E2e19h!${crypto.randomBytes(6).toString("hex")}`;
    const adminEmail = `e2e-health-adm-${runId}@example.com`;
    const empEmail = `e2e-health-emp-${runId}@example.com`;
    let adminId: string | null = null;
    let empId: string | null = null;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      adminId = (await sb.auth.admin.createUser({ email: adminEmail, password, email_confirm: true })).data.user!.id;
      await sb.from("profiles").insert({ id: adminId, full_name: "E2E Health Admin", role: "admin", is_active: true, must_change_password: false });
      empId = (await sb.auth.admin.createUser({ email: empEmail, password, email_confirm: true })).data.user!.id;
      await sb.from("profiles").insert({ id: empId, full_name: "E2E Health Emp", role: "employee", is_active: true, must_change_password: false });

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(adminEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.goto("/fr/config/health");
      const main = page.locator("#main-content");
      await expect(main.getByRole("heading", { name: "Santé du système" })).toBeVisible();
      await expect(main.getByText("Dernière synchronisation").filter({ visible: true })).toBeVisible();
      await expect(main.getByText("Budget IA du mois")).toHaveCount(0);
      await expect(main.getByText("Stockage enregistré (base)").filter({ visible: true })).toBeVisible();
      await page.screenshot({ path: path.join(SHOTS_DIR, "health-fr-desktop.png"), fullPage: true });

      await page.getByRole("button", { name: /Thème/i }).click();
      await page.getByRole("menuitemradio", { name: /Sombre/i }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS_DIR, "health-dark-desktop.png"), fullPage: true });

      await page.getByRole("button", { name: /Thème/i }).click();
      await page.getByRole("menuitemradio", { name: /Clair/i }).click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/ar/config/health");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { name: "صحة النظام" })).toBeVisible();
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS_DIR, "health-ar-mobile.png"), fullPage: true });

      // Employee must be denied access to /config/health
      const empCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      try {
        const empPage = await empCtx.newPage();
        await empPage.goto("/fr/login");
        await empPage.getByLabel("Adresse e-mail").fill(empEmail);
        await empPage.getByLabel("Mot de passe").fill(password);
        await empPage.getByRole("button", { name: "Se connecter" }).click();
        await empPage.waitForURL("**/fr/dashboard");
        await empPage.goto("/fr/config/health");
        await expect(empPage.getByText("Stockage enregistré (base)")).toHaveCount(0);
      } finally {
        await empCtx.close();
      }
    } finally {
      await ctx.close();
      if (empId) {
        await sb.from("profiles").delete().eq("id", empId);
        await sb.auth.admin.deleteUser(empId);
      }
      if (adminId) {
        await sb.from("profiles").delete().eq("id", adminId);
        await sb.auth.admin.deleteUser(adminId);
      }
    }
  });
});
