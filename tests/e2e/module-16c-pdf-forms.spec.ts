import crypto from "node:crypto";
import { PDFDocument } from "@cantoo/pdf-lib";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

test.describe("Module 16C: Identity card, PDF form filling, Arabic RTL & 390px phone", () => {
  test("saves identity + consent, uploads an empty fillable PDF twice (hash reuse), previews filled PDF, checks AR RTL and 390px", async ({ browser }) => {
    const sb = createServiceClient();
    const runId = Date.now();
    const password = `E2e16c!${crypto.randomBytes(6).toString("hex")}`;
    const adminEmail = `e2e-16c-adm-${runId}@example.com`;
    let adminId: string | null = null;
    let studentId: string | null = null;
    const tplIds: string[] = [];

    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const form = doc.getForm();
    form.createTextField("student_last_name").addToPage(page, { x: 50, y: 760, width: 200, height: 22 });
    const pdfBuffer = Buffer.from(await doc.save());
    const fileHash = crypto.createHash("sha256").update(pdfBuffer).digest("hex");

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const au = await sb.auth.admin.createUser({ email: adminEmail, password, email_confirm: true });
      adminId = au.data.user!.id;
      await sb.from("profiles").insert({ id: adminId, full_name: "E2E 16C Admin", role: "admin", is_active: true, must_change_password: false });
      const [{ data: fr }, { data: master }] = await Promise.all([
        sb.from("countries").select("id").eq("code", "fr").single(),
        sb.from("levels").select("id").eq("code", "master").single(),
      ]);
      const { data: stu } = await sb.from("students").insert({
        first_name: "Élodie", last_name: `TestPdf${runId}`, country_id: fr!.id, level_id: master!.id, created_by: adminId, assigned_to: adminId,
      }).select("id").single();
      studentId = stu!.id;

      const pageUi = await ctx.newPage();
      const cspErrors: string[] = [];
      pageUi.on("console", (msg) => {
        if (msg.type() === "error" && /content security policy|csp|frame-src|violates/i.test(msg.text())) {
          cspErrors.push(msg.text());
        }
      });
      await pageUi.goto("/fr/login");
      await pageUi.getByLabel("Adresse e-mail").fill(adminEmail);
      await pageUi.getByLabel("Mot de passe").fill(password);
      await pageUi.getByRole("button", { name: "Se connecter" }).click();
      await pageUi.waitForURL("**/fr/dashboard");

      await pageUi.goto(`/fr/students/${studentId}`);
      await expect(pageUi.getByText("Identité", { exact: true }).filter({ visible: true })).toBeVisible();
      await pageUi.getByRole("button", { name: "Modifier" }).first().click();
      await pageUi.locator("#id-birth-place").fill("Tunis");
      await pageUi.locator("#id-consent").fill("2026-12-24");
      await pageUi.getByRole("button", { name: "Enregistrer" }).click();
      await expect(pageUi.locator("#id-birth-place")).toBeHidden();
      await expect(pageUi.getByText("Tunis").filter({ visible: true })).toBeVisible();
      await pageUi.reload();
      await expect(pageUi.getByText("Consentement IA").filter({ visible: true })).toBeVisible();
      await expect(pageUi.getByText("Tunis").filter({ visible: true })).toBeVisible();

      const tplName = `zz_test_form_${runId}`;
      await pageUi.getByRole("link", { name: "Remplir un formulaire" }).click();
      await pageUi.waitForURL(`**/fr/students/${studentId}/forms`);
      await pageUi.locator("#pdf-tpl-name").fill(tplName);
      await pageUi.locator("input[type='file'][accept='application/pdf']").setInputFiles({ name: `e2e-${runId}.pdf`, mimeType: "application/pdf", buffer: pdfBuffer });
      await expect(pageUi.getByText("Formulaire importé.", { exact: true }).filter({ visible: true })).toBeVisible();

      const { data: tplRow } = await sb.from("pdf_form_templates").select("id, storage_path").eq("file_hash", fileHash).single();
      if (tplRow) tplIds.push(tplRow.id);

      // A8: An empty/failed mapping is not marked "reused" until saved as ready.
      await pageUi.getByRole("button", { name: "Modifier le mappage" }).click();
      await pageUi.getByRole("button", { name: "Enregistrer le mappage" }).click();
      await expect(pageUi.getByText("Mappage enregistré.", { exact: true }).filter({ visible: true })).toBeVisible();

      // Second upload of identical bytes reuses existing READY template (0 AI calls)
      await pageUi.locator("input[type='file'][accept='application/pdf']").setInputFiles({ name: `e2e-dup-${runId}.pdf`, mimeType: "application/pdf", buffer: pdfBuffer });
      await expect(pageUi.getByText("Formulaire déjà connu").filter({ visible: true }).first()).toBeVisible();

      await pageUi.getByRole("button", { name: "Aperçu" }).click();
      const previewFrame = pageUi.locator("iframe[title='Aperçu PDF rempli']");
      await expect(previewFrame).toBeVisible();
      // A1: Must use blob: URL (never data:), with zero CSP errors in console, and offer Open in new tab.
      const frameSrc = await previewFrame.getAttribute("src");
      expect(frameSrc?.startsWith("blob:")).toBe(true);
      await expect(pageUi.getByRole("link", { name: "Ouvrir dans un nouvel onglet" })).toBeVisible();
      expect(cspErrors).toHaveLength(0);

      // Arabic RTL + 390px phone viewport
      await pageUi.setViewportSize({ width: 390, height: 844 });
      await pageUi.goto(`/ar/students/${studentId}/forms`);
      await expect(pageUi.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(pageUi.getByRole("heading", { name: tplName })).toBeVisible();
    } finally {
      await ctx.close();
      for (const tid of tplIds) {
        const { data: t } = await sb.from("pdf_form_templates").select("storage_path").eq("id", tid).maybeSingle();
        await sb.from("pdf_form_templates").delete().eq("id", tid);
        if (t?.storage_path) await sb.storage.from("pdf-templates").remove([t.storage_path]);
      }
      if (studentId) {
        await sb.from("student_saved_forms").delete().eq("student_id", studentId);
        await sb.from("student_identity").delete().eq("student_id", studentId);
        await sb.from("students").delete().eq("id", studentId);
      }
      if (adminId) {
        await sb.from("profiles").delete().eq("id", adminId);
        await sb.auth.admin.deleteUser(adminId);
      }
    }
  });
});
