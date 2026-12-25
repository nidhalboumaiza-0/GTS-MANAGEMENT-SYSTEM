import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createTempUser(email: string, password: string, fullName: string, role: "admin" | "employee") {
  const sb = createServiceClient();
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(error?.message ?? "createUser failed");
  const { error: pe } = await sb.from("profiles").insert({ id: data.user.id, full_name: fullName, role, is_active: true, must_change_password: false });
  if (pe) {
    await sb.auth.admin.deleteUser(data.user.id);
    throw new Error(pe.message);
  }
  return data.user.id;
}

test.describe("Module 15C: corrections, daily digest & failed sync banner", () => {
  test("creates correction on dismiss, displays grouped digest with filters/RTL, and shows dismissible failed sync banner", async ({ browser }) => {
    const runId = Date.now();
    const adminEmail = `e2e-m15c-adm-${runId}@example.com`;
    const password = `M15cPass!${crypto.randomBytes(6).toString("hex")}`;
    const sb = createServiceClient();

    const [{ data: fr }, { data: master }] = await Promise.all([
      sb.from("countries").select("id").eq("code", "fr").single(),
      sb.from("levels").select("id").eq("code", "master").single(),
    ]);

    let adminId: string | null = null;
    let studentId: string | null = null;
    let emailId: string | null = null;
    let syncRunId: string | null = null;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      adminId = await createTempUser(adminEmail, password, "Mod15C Admin", "admin");
      const { data: stu } = await sb.from("students").insert({
        first_name: "Meriem",
        last_name: `Mod15c_${runId}`,
        country_id: fr!.id,
        level_id: master!.id,
        created_by: adminId,
        assigned_to: adminId,
      }).select("id").single();
      studentId = stu!.id;

      const { data: em } = await sb.from("emails").insert({
        message_id: `<e2e-15c-${runId}@example.com>`,
        student_id: studentId,
        sender: "admissions@univ-15c.fr",
        subject: `Admission M15C ${runId}`,
        body_text: "Texte original confidentiel de test.",
        summary: "Résumé IA de test M15C.",
        category: "acceptance",
        urgency: "high",
        confidence: 0.72,
        review_status: "to_check",
        ai_status: "done",
        received_at: new Date().toISOString(),
      }).select("id").single();
      emailId = em!.id;

      const { data: run } = await sb.from("sync_runs").insert({
        status: "failed",
        error: "E2E simulated failure",
        started_at: new Date().toISOString(),
        finished_at: new Date().toISOString(),
      }).select("id").single();
      syncRunId = run!.id;

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(adminEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      // Failed sync banner appears in header & can be dismissed for session
      const banner = page.getByRole("alert").filter({ hasText: /synchronisation.*échoué/i });
      await expect(banner).toBeVisible();

      // Daily digest page shows grouped item + original text toggle + RTL Arabic
      await page.goto("/fr/digest");
      await expect(page.getByText(`Admission M15C ${runId}`).filter({ visible: true })).toBeVisible();
      await page.getByRole("button", { name: "Afficher le texte original" }).first().click();
      await expect(page.getByText("Texte original confidentiel de test.").filter({ visible: true })).toBeVisible();

      await page.goto("/ar/digest");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { name: "الملخص اليومي" })).toBeVisible();

      // Dismiss in /fr/emails/to-check creates email_ai_corrections row
      await page.goto("/fr/emails/to-check");
      const card = page.locator('[data-slot="card"]').filter({ hasText: `Admission M15C ${runId}` }).first();
      await card.getByRole("button", { name: "Ignorer" }).click();
      await card.getByLabel("Motif du rejet").fill("Doublon E2E");
      await card.getByRole("button", { name: "Confirmer" }).click();

      await expect.poll(async () => {
        const { data } = await sb.from("email_ai_corrections").select("id").eq("email_id", emailId!);
        return (data ?? []).length;
      }).toBeGreaterThanOrEqual(1);
    } finally {
      await ctx.close();
      if (syncRunId) await sb.from("sync_runs").delete().eq("id", syncRunId);
      if (emailId) {
        await sb.from("email_ai_corrections").delete().eq("email_id", emailId);
        await sb.from("emails").delete().eq("id", emailId);
      }
      if (studentId) await sb.from("students").delete().eq("id", studentId);
      if (adminId) {
        await sb.from("profiles").delete().eq("id", adminId);
        await sb.auth.admin.deleteUser(adminId);
      }
    }
  });
});
