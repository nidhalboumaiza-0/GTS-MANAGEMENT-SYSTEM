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

test.describe("Module 15D: visible skipped attachments badge", () => {
  test("shows skipped attachment badge and plain-word reason in fr and ar across Emails, to-check, and digest", async ({ browser }) => {
    const runId = Date.now();
    const adminEmail = `e2e-m15d-adm-${runId}@example.com`;
    const password = `M15dPass!${crypto.randomBytes(6).toString("hex")}`;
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
      adminId = await createTempAdmin(adminEmail, password, "Mod15D Admin");
      const { data: stu } = await sb.from("students").insert({
        first_name: "Yassine",
        last_name: `Mod15d_${runId}`,
        country_id: fr!.id,
        level_id: master!.id,
        created_by: adminId,
        assigned_to: adminId,
      }).select("id").single();
      studentId = stu!.id;

      const { data: em } = await sb.from("emails").insert({
        message_id: `<e2e-15d-${runId}@example.com>`,
        student_id: studentId,
        sender: "parent@gmail.com",
        subject: `Facture M15D ${runId}`,
        body_text: "Veuillez trouver la facture ci-jointe.",
        summary: "Pièce jointe envoyée par un compte personnel.",
        category: "payment_requested",
        urgency: "high",
        confidence: 0.72,
        review_status: "to_check",
        ai_status: "done",
        attachments: [{ name: "facture.pdf", contentType: "application/pdf", size: 2048, part: "att-1" }],
        ai_attachment_meta: {
          read: [],
          skipped: [{ name: "facture.pdf", reason: "sensitive_filename" }],
          senderClass: "personal",
        },
        received_at: new Date().toISOString(),
      }).select("id").single();
      emailId = em!.id;

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(adminEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.goto(`/fr/students/${studentId}?tab=emails`);
      await expect(page.getByText("Non lue par l’IA : document financier ou d’identité").filter({ visible: true }).first()).toBeVisible();

      await page.goto("/fr/emails/to-check");
      await expect(page.getByText(`Facture M15D ${runId}`).filter({ visible: true })).toBeVisible();
      await expect(page.getByText(/1 pièce jointe non lue par l’IA/).filter({ visible: true }).first()).toBeVisible();

      await page.goto("/fr/digest");
      await expect(page.getByText(`Facture M15D ${runId}`).filter({ visible: true })).toBeVisible();
      await expect(page.getByText(/1 pièce jointe non lue par l’IA/).filter({ visible: true }).first()).toBeVisible();

      await page.goto("/ar/digest");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByText(/مرفق واحد لم يقرأه الذكاء الاصطناعي/).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText(/مستند مالي أو هوية/).filter({ visible: true }).first()).toBeVisible();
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
