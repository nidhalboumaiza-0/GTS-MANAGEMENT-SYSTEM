import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const TINY_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const TINY_PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n",
  "utf8",
);

async function createStaffAccount(opts: {
  email: string;
  password: string;
  fullName: string;
  role: "admin" | "employee";
}) {
  const adminService = createServiceClient();
  const { data, error } = await adminService.auth.admin.createUser({
    email: opts.email,
    password: opts.password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(error?.message ?? "createUser failed");
  await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: opts.fullName,
    role: opts.role,
    is_active: true,
    must_change_password: false,
  });
  return data.user.id;
}

test.describe("Module 8: documents checklist, upload, preview, validate, and reject", () => {
  test("employee uploads PDF and photo from mobile screen, validates to complete file, rejects to reopen, and admin sees history", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const runId = Date.now();
    const empEmail = `e2e-doc-emp-${runId}@example.com`;
    const adminEmail = `e2e-doc-adm-${runId}@example.com`;
    const password = `DocPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();

    const [empId, adminId] = await Promise.all([
      createStaffAccount({ email: empEmail, password, fullName: "Doc Employee", role: "employee" }),
      createStaffAccount({ email: adminEmail, password, fullName: "Doc Admin", role: "admin" }),
    ]);

    const { data: france } = await adminService.from("countries").select("id").eq("code", "fr").single();
    const { data: master } = await adminService.from("levels").select("id").eq("code", "master").single();
    const { data: student } = await adminService
      .from("students")
      .insert({
        first_name: "Ines",
        last_name: `Docs${runId}`,
        country_id: france!.id,
        level_id: master!.id,
        created_by: empId,
        assigned_to: empId,
      })
      .select("id")
      .single();
    const studentId = student!.id;

    const empCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      const page = await empCtx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await page.getByLabel(/Mot de passe/i).fill(password);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.goto(`/fr/students/${studentId}`);
      await expect(page.getByText("0/4").filter({ visible: true }).first()).toBeVisible();

      const passportCard = page.getByTestId("checklist-doc-passport");
      const passportPicker = passportCard.locator('input[type="file"]').first();
      await expect(passportPicker).toHaveAttribute(
        "accept",
        "image/jpeg,image/png,application/pdf",
      );

      // HEIC file dragged/selected on desktop is rejected cleanly client-side
      await passportPicker.setInputFiles({
        name: "iphone.heic",
        mimeType: "image/heic",
        buffer: Buffer.from("fake-heic"),
      });
      await expect(
        passportCard.getByText(/Les photos HEIC ne sont pas prises en charge ici/i).filter({ visible: true }),
      ).toBeVisible();

      // Upload PDF + PNG together on phone viewport -> becomes Reçu automatically
      await passportPicker.setInputFiles([
        { name: "passport.pdf", mimeType: "application/pdf", buffer: TINY_PDF_BYTES },
        { name: "passport-photo.png", mimeType: "image/png", buffer: TINY_PNG_BYTES },
      ]);

      await expect(passportCard.getByText("Fichiers originaux (2)").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
      await expect(passportCard.getByText("passport.pdf", { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(passportCard.getByText("passport-photo.png", { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(passportCard.getByText("Reçu", { exact: true }).filter({ visible: true })).toBeVisible();

      // Preview signed URL opens dialog cleanly & Download uses the saved upload filename
      await passportCard.getByRole("button", { name: "Aperçu" }).first().click();
      const previewDialog = page.getByRole("dialog");
      await expect(previewDialog).toBeVisible();
      await expect(previewDialog.getByText("passport.pdf").filter({ visible: true })).toBeVisible();
      await previewDialog.getByRole("button", { name: "Fermer" }).last().click();

      const downloadPromise = page.waitForEvent("download");
      await passportCard.getByRole("button", { name: "Télécharger" }).first().click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe("passport.pdf");

      // Remove second file (PNG) with confirmation dialog -> leaves PDF intact
      await passportCard.getByRole("button", { name: "Supprimer" }).nth(1).click();
      const removeDialog = page.getByRole("alertdialog");
      await expect(removeDialog).toBeVisible();
      await removeDialog.getByRole("button", { name: "Supprimer" }).click();
      await expect(removeDialog).toHaveCount(0);
      await expect(passportCard.getByRole("button", { name: "Aperçu" })).toHaveCount(1, { timeout: 30_000 });

      // Upload & validate remaining non-translation docs
      for (const code of ["baccalaureate", "id_card"]) {
        const card = page.getByTestId(`checklist-doc-${code}`);
        await card.locator('input[type="file"]').first().setInputFiles({
          name: `${code}.pdf`,
          mimeType: "application/pdf",
          buffer: TINY_PDF_BYTES,
        });
        await expect(card.getByRole("button", { name: "Valider" })).toBeVisible({ timeout: 30_000 });
        await card.getByRole("button", { name: "Valider" }).click();
        await expect(card.getByText("Validé", { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 30_000 });
      }

      await passportCard.getByRole("button", { name: "Valider" }).click();
      await expect(passportCard.getByText("Validé", { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 30_000 });

      // Master doc requiring translation: upload original -> mark À traduire -> upload translation -> validate
      const licenceCard = page.getByTestId("checklist-doc-licence_diploma");
      await licenceCard.locator('input[type="file"]').first().setInputFiles({
        name: "licence.pdf",
        mimeType: "application/pdf",
        buffer: TINY_PDF_BYTES,
      });
      await expect(licenceCard.getByRole("button", { name: "À traduire" })).toBeVisible({ timeout: 30_000 });
      await licenceCard.getByRole("button", { name: "À traduire" }).click();
      await expect(licenceCard.getByRole("button", { name: "Valider" })).toHaveCount(0);

      await licenceCard.locator('input[type="file"]').nth(2).setInputFiles({
        name: "licence-fr.pdf",
        mimeType: "application/pdf",
        buffer: TINY_PDF_BYTES,
      });
      await expect(licenceCard.getByText("Traduit", { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 20_000 });
      await licenceCard.getByRole("button", { name: "Valider" }).click();

      await expect(page.getByText("4/4").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText("Complet", { exact: true }).filter({ visible: true }).first()).toBeVisible();

      // Reject a validated document -> requires reason, reopens completed file
      await passportCard.getByRole("button", { name: "Refuser" }).click();
      const rejectDialog = page.getByRole("dialog");
      await rejectDialog.getByRole("button", { name: /Confirmer le refus/i }).click();
      await expect(rejectDialog.getByText(/Le motif de refus est obligatoire/i).filter({ visible: true })).toBeVisible();

      await rejectDialog.getByRole("textbox").fill("Scan flou");
      await rejectDialog.getByRole("button", { name: /Confirmer le refus/i }).click();

      await expect(passportCard.getByText("Rejeté", { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 30_000 });
      await expect(passportCard.getByText(/Scan flou/i).filter({ visible: true })).toBeVisible();
      await expect(page.getByText("Ouvert", { exact: true }).filter({ visible: true }).first()).toBeVisible();

      // Admin checks student History tab sees file upload, view, and status transitions
      const adminPage = await adminCtx.newPage();
      await adminPage.goto("/fr/login");
      await adminPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await adminPage.getByLabel(/Mot de passe/i).fill(password);
      await adminPage.getByRole("button", { name: /Se connecter/i }).click();
      await adminPage.waitForURL("**/fr/dashboard");

      await adminPage.goto(`/fr/students/${studentId}?tab=history`);
      await expect(adminPage.getByText(/a téléversé un fichier/i).filter({ visible: true }).first()).toBeVisible();
      await expect(adminPage.getByText(/a consulté le fichier/i).filter({ visible: true }).first()).toBeVisible();
      await expect(adminPage.getByText(/a téléchargé le fichier/i).filter({ visible: true }).first()).toBeVisible();
      await expect(adminPage.getByText(/a modifié Passeport/i).filter({ visible: true }).first()).toBeVisible();
    } finally {
      const { data: files } = await adminService
        .from("document_files")
        .select("storage_path")
        .eq("student_id", studentId);
      const paths = (files ?? []).map((f) => f.storage_path);
      if (paths.length > 0) {
        await adminService.storage.from("student-files").remove(paths);
      }
      await adminService.from("students").delete().eq("id", studentId);
      await adminService.auth.admin.deleteUser(empId);
      await adminService.auth.admin.deleteUser(adminId);
      await empCtx.close();
      await adminCtx.close();
    }
  });
});
