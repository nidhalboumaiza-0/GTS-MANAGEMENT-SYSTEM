import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createTempAdmin(email: string, password: string, fullName: string) {
  const sb = createServiceClient();
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(error?.message ?? "createUser failed");
  const { error: pe } = await sb.from("profiles").insert({
    id: data.user.id,
    full_name: fullName,
    role: "admin",
    is_active: true,
    must_change_password: false,
  });
  if (pe) {
    await sb.auth.admin.deleteUser(data.user.id);
    throw new Error(pe.message);
  }
  return data.user.id;
}

test.describe("Module 15E: unmatched AI candidates and importance badge", () => {
  test("shows AI candidate on Unmatched tab, links in one click, and displays importance badge on student Emails tab", async ({ browser }) => {
    const runId = Date.now();
    const adminEmail = `e2e-m15e-adm-${runId}@example.com`;
    const password = `M15ePass!${crypto.randomBytes(6).toString("hex")}`;
    const sb = createServiceClient();

    const [{ data: fr }, { data: master }] = await Promise.all([
      sb.from("countries").select("id").eq("code", "fr").single(),
      sb.from("levels").select("id").eq("code", "master").single(),
    ]);

    let adminId: string | null = null;
    let studentId: string | null = null;
    let emailId: string | null = null;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      adminId = await createTempAdmin(adminEmail, password, "Mod15E Admin");
      const { data: stu } = await sb.from("students").insert({
        first_name: "Ines",
        last_name: `Mod15e_${runId}`,
        country_id: fr!.id,
        level_id: master!.id,
        created_by: adminId,
        assigned_to: adminId,
      }).select("id").single();
      studentId = stu!.id;

      const { data: em } = await sb.from("emails").insert({
        message_id: `<e2e-15e-${runId}@example.com>`,
        student_id: null,
        sender: "appointments@almaviva.com",
        subject: `RDV Visa M15E ${runId}`,
        body_text: "Votre rendez-vous visa est confirmé dans 3 jours.",
        summary: "Convocation visa dans 3 jours.",
        category: "visa_update",
        urgency: "high",
        importance: 5,
        importance_reason: "RDV visa dans 3 jours",
        is_restricted: false,
        ai_match_status: "candidates",
        ai_match_candidates: [{
          studentId,
          studentName: `Ines Mod15e_${runId}`,
          applicationId: null,
          universityName: null,
          score: 0.98,
          tier: "sure",
          reasons: ["same_passport"],
        }],
        received_at: new Date().toISOString(),
      }).select("id").single();
      emailId = em!.id;

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(adminEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.goto("/fr/emails?tab=unmatched");
      const card = page.locator('[data-slot="card"]').filter({ hasText: `RDV Visa M15E ${runId}` }).first();
      await expect(card.getByText("Même passeport").filter({ visible: true })).toBeVisible();
      await card.getByRole("button", { name: "Lier à cet étudiant" }).click();

      await expect.poll(async () => {
        const { data } = await sb.from("emails").select("student_id").eq("id", emailId!).single();
        return data?.student_id ?? null;
      }).toBe(studentId);

      await page.goto(`/fr/students/${studentId}?tab=emails`);
      await expect(page.getByRole("heading", { name: `RDV Visa M15E ${runId}` })).toBeVisible();
      await expect(page.getByText("Importance 5/5").filter({ visible: true }).first()).toBeVisible();
    } finally {
      await ctx.close();
      if (emailId) await sb.from("emails").delete().eq("id", emailId);
      if (studentId) await sb.from("students").delete().eq("id", studentId);
      if (adminId) {
        await sb.from("profiles").delete().eq("id", adminId);
        await sb.auth.admin.deleteUser(adminId);
      }
    }
  });
});
