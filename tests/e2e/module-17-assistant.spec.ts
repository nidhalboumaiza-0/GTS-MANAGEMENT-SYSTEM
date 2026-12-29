import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const SHOTS_DIR = path.resolve(process.cwd(), "test-results/screenshots/module-17");
const SHOTS_17B_DIR = path.resolve(process.cwd(), "test-results/screenshots/module-17b");

test.describe("Module 17: AI Chat page, drawer reopen persistence, streaming, dark mode, AR RTL & 390px", () => {
  test("tests drawer Escape + reopen persistence (1 thread), full page greeting stream, dark mode, AR RTL & 390px", async ({ browser }) => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    fs.mkdirSync(SHOTS_17B_DIR, { recursive: true });
    const sb = createServiceClient();
    const runId = Date.now();
    const password = `E2e17!${crypto.randomBytes(6).toString("hex")}`;
    const userEmail = `e2e-chat17-${runId}@example.com`;
    let userId: string | null = null;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const au = await sb.auth.admin.createUser({ email: userEmail, password, email_confirm: true });
      userId = au.data.user!.id;
      await sb.from("profiles").insert({ id: userId, full_name: "E2E Chat17", role: "employee", is_active: true, must_change_password: false });
      const { data: student } = await sb.from("students").select("id").limit(1).maybeSingle();

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(userEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      // A1: Open drawer on a student page, send deterministic greeting (no AI key needed), Escape, reopen -> same messages & 1 thread
      if (student?.id) await page.goto(`/fr/students/${student.id}`);
      await page.getByRole("button", { name: "Ouvrir l’assistant IA" }).click();
      const dialog = page.getByRole("dialog", { name: "Assistant IA" });
      await expect(dialog).toBeVisible();
      const drawerComposer = dialog.getByPlaceholder("Posez une question (Entrée pour envoyer, Maj+Entrée pour une ligne)…");
      await drawerComposer.fill("Bonjour");
      await drawerComposer.press("Enter");
      await expect(dialog.getByText("Bonjour ! Je suis l’assistant de l’agence.").filter({ visible: true })).toBeVisible({ timeout: 15_000 });
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      await page.getByRole("button", { name: "Ouvrir l’assistant IA" }).click();
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("Bonjour ! Je suis l’assistant de l’agence.").filter({ visible: true })).toBeVisible({ timeout: 15_000 });
      await page.screenshot({ path: path.join(SHOTS_17B_DIR, "panel-reopened.png"), fullPage: false });
      const { count: threadCount } = await sb.from("chat_threads").select("id", { count: "exact", head: true }).eq("user_id", userId);
      expect(threadCount).toBe(1);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      // Full /assistant page (FR desktop light)
      await page.goto("/fr/assistant");
      await expect(page.getByRole("heading", { name: "Assistant IA" })).toBeVisible();
      await page.getByRole("button", { name: "Nouvelle conversation" }).click();
      const composer = page.getByPlaceholder("Posez une question (Entrée pour envoyer, Maj+Entrée pour une ligne)…");
      await composer.fill("Bonjour");
      await composer.press("Enter");
      await expect(page.getByText("Bonjour ! Je suis l’assistant de l’agence.").filter({ visible: true })).toBeVisible({ timeout: 15_000 });
      await page.screenshot({ path: path.join(SHOTS_DIR, "chat-fr-desktop.png"), fullPage: false });

      // Dark mode screenshot via real theme switcher
      await page.getByRole("button", { name: /Thème/i }).click();
      await page.getByRole("menuitemradio", { name: /Sombre/i }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await page.screenshot({ path: path.join(SHOTS_DIR, "chat-dark-desktop.png"), fullPage: false });

      // Arabic RTL + 390px phone viewport
      await page.getByRole("button", { name: /Thème/i }).click();
      await page.getByRole("menuitemradio", { name: /Clair/i }).click();
      await expect(page.locator("html")).not.toHaveClass(/dark/);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/ar/assistant");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { name: "المساعد الذكي" })).toBeVisible();
      await expect(page.getByRole("button", { name: "المحادثات" })).toBeVisible();
      await page.screenshot({ path: path.join(SHOTS_DIR, "chat-ar-mobile.png"), fullPage: false });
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
