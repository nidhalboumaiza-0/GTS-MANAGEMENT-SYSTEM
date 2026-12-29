import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const SHOTS_DIR = path.resolve(process.cwd(), "test-results/screenshots/module-17b");

test.describe("Module 17B: Catalog AI draft panel, domain prefill, and translation card", () => {
  test("renders Fill from text (FR desktop, dark, AR mobile 390px) and translation card on university detail", async ({ browser }) => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    const sb = createServiceClient();
    const runId = Date.now();
    const password = `E2e17b!${crypto.randomBytes(6).toString("hex")}`;
    const userEmail = `e2e-cat17b-${runId}@example.com`;
    let userId: string | null = null;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const au = await sb.auth.admin.createUser({ email: userEmail, password, email_confirm: true });
      userId = au.data.user!.id;
      await sb.from("profiles").insert({ id: userId, full_name: "E2E Cat17B", role: "employee", is_active: true, must_change_password: false });
      const { data: uni } = await sb
        .from("universities")
        .select("id")
        .not("how_to_apply", "is", null)
        .limit(1)
        .maybeSingle();

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(userEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      // New university form prefilled via ?domain= (C3) with Fill from text panel (FR desktop light)
      await page.goto("/fr/universities/new?domain=example-uni.eu");
      const main = page.locator("#main-content");
      await expect(main.getByText("Remplir depuis un texte").filter({ visible: true })).toBeVisible();
      await expect(main.locator('input[type="url"]').first()).toHaveValue("https://example-uni.eu");
      await page.screenshot({ path: path.join(SHOTS_DIR, "fill-from-text-fr-desktop.png"), fullPage: false });

      // Dark mode via real theme switcher
      await page.getByRole("button", { name: /Thème/i }).click();
      await page.getByRole("menuitemradio", { name: /Sombre/i }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await page.screenshot({ path: path.join(SHOTS_DIR, "fill-from-text-dark.png"), fullPage: false });

      // University detail page translation card
      await page.getByRole("button", { name: /Thème/i }).click();
      await page.getByRole("menuitemradio", { name: /Clair/i }).click();
      await expect(page.locator("html")).not.toHaveClass(/dark/);
      if (uni?.id) {
        await page.goto(`/fr/universities/${uni.id}`);
        const card = page.locator("#main-content").getByText("Traduction des conditions").filter({ visible: true }).first();
        await expect(card).toBeVisible();
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(SHOTS_DIR, "translation-card.png"), fullPage: false });
      }

      // Arabic RTL + 390px phone viewport
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/ar/universities/new?domain=example-uni.eu");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.locator("#main-content").getByText("ملء من نص").filter({ visible: true })).toBeVisible();
      await page.screenshot({ path: path.join(SHOTS_DIR, "fill-from-text-ar-mobile.png"), fullPage: false });
    } finally {
      await ctx.close();
      if (userId) {
        await sb.from("profiles").delete().eq("id", userId);
        await sb.auth.admin.deleteUser(userId);
      }
    }
  });
});
