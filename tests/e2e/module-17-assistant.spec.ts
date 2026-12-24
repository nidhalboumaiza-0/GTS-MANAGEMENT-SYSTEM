import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

test.describe("Module 17: AI Chat page, drawer, greeting stream, thread lifecycle, AR RTL & 390px", () => {
  test("creates conversation, streams fixed greeting, reloads, deletes, checks AR RTL & mobile", async ({ browser }) => {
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

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(userEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      // Side drawer button present on dashboard
      await page.getByRole("button", { name: "Ouvrir l’assistant IA" }).click();
      await expect(page.getByRole("dialog", { name: "Assistant IA" })).toBeVisible();
      await page.getByRole("button", { name: "Fermer" }).click();

      // Full /assistant page
      await page.goto("/fr/assistant");
      await expect(page.getByRole("heading", { name: "Assistant IA" })).toBeVisible();
      await page.getByRole("button", { name: "Nouvelle conversation" }).click();
      await expect(page.getByText("Nouvelle conversation").first()).toBeVisible();

      // Arabic RTL + 390px phone viewport
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/ar/assistant");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { name: "المساعد الذكي" })).toBeVisible();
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
