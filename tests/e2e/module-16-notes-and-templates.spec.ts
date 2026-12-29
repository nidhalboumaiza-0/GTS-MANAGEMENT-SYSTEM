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

test.describe("Module 16: student notes card & reply templates", () => {
  test("displays AI note with source link, lets staff add/edit human note, and lets admin create a reply template", async ({ browser }) => {
    const runId = Date.now();
    const adminEmail = `e2e-m16-adm-${runId}@example.com`;
    const password = `M16Pass!${crypto.randomBytes(6).toString("hex")}`;
    const sb = createServiceClient();

    const [{ data: fr }, { data: master }] = await Promise.all([
      sb.from("countries").select("id").eq("code", "fr").single(),
      sb.from("levels").select("id").eq("code", "master").single(),
    ]);

    let adminId: string | null = null;
    let studentId: string | null = null;
    let emailId: string | null = null;
    const tplName = `zz_test_tpl_e2e_${runId}`;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      adminId = await createTempAdmin(adminEmail, password, "Mod16 Admin");
      const { data: stu } = await sb.from("students").insert({
        first_name: "Nadia",
        last_name: `Mod16_${runId}`,
        country_id: fr!.id,
        level_id: master!.id,
        created_by: adminId,
        assigned_to: adminId,
      }).select("id").single();
      studentId = stu!.id;

      const { data: em } = await sb.from("emails").insert({
        message_id: `<e2e-16-${runId}@example.com>`,
        student_id: studentId,
        sender: "admissions@univ-16.fr",
        subject: "Documents demandés M16",
        summary: "Envoyer le relevé certifié.",
        category: "documents_requested",
        ai_status: "done",
        is_restricted: false,
        received_at: new Date().toISOString(),
      }).select("id").single();
      emailId = em!.id;

      await sb.from("student_notes").insert({
        student_id: studentId,
        last_built_at: new Date().toISOString(),
        items: [{
          id: "ai-note-1",
          kind: "pending_action",
          text: `Action IA ${runId}`,
          due_date: "2027-01-20",
          source_email_ids: [emailId],
          edited_by_human: false,
          edited_by: null,
          updated_at: new Date().toISOString(),
        }],
      });

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(adminEmail);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.goto(`/fr/students/${studentId}`);
      // A12: Scope to visible tabpanel so streaming/hydration duplicates never trip strict mode.
      const panel = page.getByRole("tabpanel");
      await expect(panel.getByText(`Action IA ${runId}`).filter({ visible: true })).toBeVisible();
      await expect(panel.getByText("E-mail source #1").filter({ visible: true })).toBeVisible();

      // Edit the AI note -> becomes human-edited -> survives Rebuild
      const noteRow = panel.getByRole("listitem").filter({ hasText: `Action IA ${runId}` });
      await noteRow.getByRole("button", { name: "Modifier" }).click();
      await page.locator("#note-text").fill(`Action éditée ${runId}`);
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page.getByText(`Action éditée ${runId}`).filter({ visible: true })).toBeVisible();

      await page.getByRole("button", { name: "Reconstruire" }).click();
      const confirmDialog = page.getByRole("alertdialog");
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole("button", { name: "Reconstruire" }).click();
      await expect(confirmDialog).toBeHidden();
      await page.reload();
      await expect(page.getByText(`Action éditée ${runId}`).filter({ visible: true })).toBeVisible();
      await expect(page.getByText("Humain").filter({ visible: true })).toBeVisible();

      await page.getByRole("button", { name: "Ajouter une note" }).click();
      await page.locator("#note-text").fill(`Note humaine ${runId}`);
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page.getByText(`Note humaine ${runId}`).filter({ visible: true })).toBeVisible();

      await page.goto("/fr/config/reply-templates");
      await page.getByRole("button", { name: "Nouveau modèle" }).click();
      await page.locator("#tpl-name").fill(tplName);
      await page.locator("#tpl-subject").fill("Relance dossier");
      await page.locator("#tpl-body").fill("Bonjour, merci de nous confirmer la réception.");
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page.getByText(tplName).filter({ visible: true })).toBeVisible();
    } finally {
      await ctx.close();
      await sb.from("reply_templates").delete().eq("name", tplName);
      if (emailId) await sb.from("emails").delete().eq("id", emailId);
      if (studentId) await sb.from("students").delete().eq("id", studentId);
      if (adminId) {
        await sb.from("profiles").delete().eq("id", adminId);
        await sb.auth.admin.deleteUser(adminId);
      }
    }
  });
});
