import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const TINY_PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n",
  "utf8",
);

async function createE2EEmployee(email: string, password: string, fullName: string) {
  const adminService = createServiceClient();
  const { data, error } = await adminService.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(error?.message ?? "createUser failed");
  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: fullName,
    role: "employee",
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(profErr.message);
  }
  return data.user.id;
}

test.describe("Module 8C: applications and fees", () => {
  test("creates application in 3 clicks, marks fee paid with receipt, records student payment, and checks balance", async ({
    page,
  }) => {
    const runId = Date.now();
    const empEmail = `e2e-app-emp-${runId}@example.com`;
    const password = `AppPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    const empId = await createE2EEmployee(empEmail, password, `App Emp ${runId}`);

    const [{ data: france }, { data: master }, { data: csField }] = await Promise.all([
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "master").single(),
      adminService.from("study_fields").select("id").eq("code", "computer_science").single(),
    ]);

    // Find a real French Master CS university from the catalog
    const [{ data: frUnivs }, { data: masterLinks }, { data: csLinks }] = await Promise.all([
      adminService.from("universities").select("id, name").eq("country_id", france!.id).eq("is_active", true).neq("kind", "platform"),
      adminService.from("university_levels").select("university_id").eq("level_id", master!.id),
      adminService.from("university_study_fields").select("university_id").eq("study_field_id", csField!.id),
    ]);
    const masterSet = new Set((masterLinks ?? []).map((r) => r.university_id));
    const csSet = new Set((csLinks ?? []).map((r) => r.university_id));
    const targetUniv = (frUnivs ?? []).find((u) => masterSet.has(u.id) && csSet.has(u.id));
    expect(targetUniv).toBeTruthy();

    const { data: student, error: sErr } = await adminService
      .from("students")
      .insert({
        first_name: "Yasmine",
        last_name: `Apps${runId}`,
        country_id: france!.id,
        level_id: master!.id,
        desired_study_field_id: csField!.id,
        created_by: empId,
        assigned_to: empId,
      })
      .select("id")
      .single();
    expect(sErr).toBeNull();
    const studentId = student!.id;

    try {
      await page.goto("/fr/login");
      await page.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await page.getByLabel(/Mot de passe/i).fill(password);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.goto(`/fr/students/${studentId}?tab=applications`);
      await expect(page.getByRole("heading", { name: /Candidatures/i })).toBeVisible();

      // 3-click application creation (+ typing university name):
      // Click 1: open New application dialog
      await page.getByRole("button", { name: /Nouvelle candidature/i }).first().click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();

      // Click 2: open University combobox, type name, press Enter to select
      await dialog.locator("#app-university").click();
      await page.getByPlaceholder(/Taper le nom de l'université/i).fill(targetUniv!.name);
      await page.keyboard.press("Enter");
      await expect(dialog.getByText(new RegExp(`Aperçu catalogue — ${targetUniv!.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)).filter({ visible: true })).toBeVisible();

      // Click 3: save application
      await dialog.getByRole("button", { name: /Enregistrer la candidature/i }).click();
      await expect(page.getByText("Candidature enregistrée", { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("tab", { name: /Candidatures universités \(1\)/i })).toBeVisible({ timeout: 30_000 });

      // Change status from the list
      await page.getByRole("combobox", { name: new RegExp(`Statut de la candidature pour ${targetUniv!.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).click();
      await page.getByRole("option", { name: "Soumise" }).click();
      await expect(page.getByText("Statut mis à jour", { exact: true }).filter({ visible: true })).toBeVisible();

      // Edit documents sent after creation (1 click to save)
      await page.getByRole("button", { name: /^\d+ documents? \(modifier\)/i }).click();
      const editDocsDialog = page.getByRole("dialog");
      await expect(editDocsDialog).toBeVisible();
      await editDocsDialog.locator('input[type="checkbox"]').first().click();
      await editDocsDialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
      await expect(page.getByText("Documents envoyés mis à jour", { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(page.getByRole("button", { name: /^1 document \(modifier\)/i })).toBeVisible();

      // Mark fee paid by the agency with a receipt
      await page.getByRole("button", { name: /Marquer payé par l'agence|Enregistrer des frais payés/i }).click();
      const feeDialog = page.getByRole("dialog");
      await feeDialog.getByLabel(/Montant payé/i).fill("75.00");
      await feeDialog.locator("#fee-receipt-input").setInputFiles({
        name: "receipt.pdf",
        mimeType: "application/pdf",
        buffer: TINY_PDF_BYTES,
      });
      await feeDialog.getByRole("button", { name: /Confirmer le paiement/i }).click();
      await expect(page.getByText("Frais payé enregistré", { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 35_000 });
      await expect(page.getByRole("button", { name: "Reçu", exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(/75,00\s*€/).filter({ visible: true }).first()).toBeVisible();

      // Record partial student payment (prefilled with 75.00, change to 25.00 -> balance 50.00)
      await page.getByRole("button", { name: /Enregistrer un paiement de l'étudiant/i }).click();
      const payDialog = page.getByRole("dialog");
      await expect(payDialog.getByLabel(/Montant reçu/i)).toHaveValue("75.00");
      await payDialog.getByLabel(/Montant reçu/i).fill("25.00");
      await payDialog.getByRole("button", { name: /Enregistrer le paiement/i }).click();
      await expect(page.getByText("Paiement étudiant enregistré", { exact: true }).filter({ visible: true })).toBeVisible();

      await expect(page.getByText(/25,00\s*€/).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText(/50,00\s*€/).filter({ visible: true }).first()).toBeVisible();

      // Record remaining 50.00 -> settled
      await page.getByRole("button", { name: /Enregistrer un paiement de l'étudiant/i }).click();
      const payDialog2 = page.getByRole("dialog");
      await expect(payDialog2.getByLabel(/Montant reçu/i)).toHaveValue("50.00");
      await payDialog2.getByRole("button", { name: /Enregistrer le paiement/i }).click();
      await expect(page.getByText("Soldé", { exact: true }).filter({ visible: true })).toBeVisible();

      // Create an application with a new university inline
      const inlineUnivName = `zz_test_inline_univ_${runId}`;
      await page.getByRole("button", { name: /Nouvelle candidature/i }).first().click();
      const appDialog2 = page.getByRole("dialog");
      await appDialog2.getByRole("button", { name: "Créer une université", exact: true }).click();
      const inlineDialog = page.getByRole("dialog", { name: /Créer une université/i });
      await inlineDialog.locator("#inline-univ-name").fill(inlineUnivName);
      await inlineDialog.locator("#inline-univ-city").fill("Lyon");
      await inlineDialog.getByRole("button", { name: "Créer et sélectionner", exact: true }).click();
      await expect(appDialog2.getByText(new RegExp(`Aperçu catalogue — ${inlineUnivName}`)).filter({ visible: true })).toBeVisible();
      await appDialog2.getByRole("button", { name: /Enregistrer la candidature/i }).click();
      await expect(page.getByRole("link", { name: inlineUnivName }).first()).toBeVisible();
    } finally {
      const { data: feeRows } = await adminService.from("application_fees").select("receipt_path").eq("student_id", studentId);
      const paths = (feeRows ?? []).map((f) => f.receipt_path).filter((p): p is string => Boolean(p));
      if (paths.length > 0) await adminService.storage.from("student-files").remove(paths);
      const delStu = await adminService.from("students").delete().eq("id", studentId);
      if (delStu.error) throw new Error(delStu.error.message);
      const delUni = await adminService.from("universities").delete().eq("name", `zz_test_inline_univ_${runId}`);
      if (delUni.error) throw new Error(delUni.error.message);
      await adminService.from("profiles").delete().eq("id", empId);
      await adminService.auth.admin.deleteUser(empId);
    }
  });
});
