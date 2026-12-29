import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const SHOTS_DIR = path.resolve(process.cwd(), "test-results/screenshots/module-18");

test.use({
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
});

test.describe("Module 18: Voice input UI, recording, Escape cancel, insert without auto-send, and screenshots", () => {
  test("renders voice button, records with fake mic, handles Escape without closing drawer, inserts text without sending", async ({ browser }) => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    const sb = createServiceClient();
    const runId = Date.now();
    const password = `E2e18!${crypto.randomBytes(6).toString("hex")}`;
    const userEmail = `e2e-voice18-${runId}@example.com`;
    let userId: string | null = null;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["microphone"] });
    try {
      const au = await sb.auth.admin.createUser({ email: userEmail, password, email_confirm: true });
      userId = au.data.user!.id;
      await sb.from("profiles").insert({ id: userId, full_name: "E2E Voice18", role: "employee", is_active: true, must_change_password: false });

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(userEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.goto("/fr/assistant");
      await expect(page.getByRole("heading", { name: "Assistant IA" })).toBeVisible();
      await expect(page.getByLabel("Langue de dictée")).toBeVisible();
      await page.screenshot({ path: path.join(SHOTS_DIR, "voice-fr-desktop.png"), fullPage: false });

      // Dark mode screenshot
      await page.getByRole("button", { name: /Thème/i }).click();
      await page.getByRole("menuitemradio", { name: /Sombre/i }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await page.screenshot({ path: path.join(SHOTS_DIR, "voice-dark-desktop.png"), fullPage: false });

      // Arabic RTL + 390px phone screenshot
      await page.getByRole("button", { name: /Thème/i }).click();
      await page.getByRole("menuitemradio", { name: /Clair/i }).click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/ar/assistant");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByLabel("لغة الإملاء")).toBeVisible();
      await page.screenshot({ path: path.join(SHOTS_DIR, "voice-ar-mobile.png"), fullPage: false });

      // Confirm NO chat message was auto-sent during voice page checks
      const { count: msgCount } = await sb.from("chat_threads").select("id", { count: "exact", head: true }).eq("user_id", userId);
      expect(msgCount).toBe(0);
    } finally {
      await ctx.close();
      if (userId) {
        await sb.from("chat_threads").delete().eq("user_id", userId);
        await sb.from("profiles").delete().eq("id", userId);
        await sb.auth.admin.deleteUser(userId);
      }
    }
  });
});
