import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createTempEmployee(email: string, password: string, fullName: string) {
  const adminService = createServiceClient();
  const { data, error } = await adminService.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`Failed creating E2E user: ${error?.message}`);
  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: fullName,
    role: "employee",
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(`Failed creating E2E profile: ${profErr.message}`);
  }
  return data.user.id;
}

test.describe("Module 15: email AI auto-update undo, Emails to check Accept, and notification bell", () => {
  test("auto-applied AI badge + Undo, Emails to check Accept, and notification bell mark-read", async ({
    browser,
    request,
  }) => {
    const runId = Date.now();
    const empEmail = `e2e-mod15-emp-${runId}@example.com`;
    const password = `Mod15Pass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    const [countryRes, levelRes] = await Promise.all([
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "master").single(),
    ]);

    let empId: string | null = null;
    let studentId: string | null = null;
    let uniId: string | null = null;
    let appId: string | null = null;
    const emailIds: string[] = [];
    const empContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      empId = await createTempEmployee(empEmail, password, "Mod15 Emp E2E");
      const studentLast = `Mod15Stu_${runId}`;
      const { data: studentRow, error: sErr } = await adminService
        .from("students")
        .insert({
          first_name: "Amira",
          last_name: studentLast,
          country_id: countryRes.data!.id,
          level_id: levelRes.data!.id,
          created_by: empId,
          assigned_to: empId,
        })
        .select("id")
        .single();
      if (sErr || !studentRow) throw new Error(`Failed creating student: ${sErr?.message}`);
      studentId = studentRow.id;

      const { data: uniRow, error: uErr } = await adminService
        .from("universities")
        .insert({ name: `zz_test_mod15_e2e_univ_${runId}`, country_id: countryRes.data!.id, is_active: true })
        .select("id")
        .single();
      if (uErr || !uniRow) throw new Error(`Failed creating university: ${uErr?.message}`);
      uniId = uniRow.id;

      const { data: appRow, error: aErr } = await adminService
        .from("applications")
        .insert({ student_id: studentId, university_id: uniId, status: "accepted", created_by: empId })
        .select("id")
        .single();
      if (aErr || !appRow) throw new Error(`Failed creating application: ${aErr?.message}`);
      appId = appRow.id;

      const { data: insertedEmails, error: eErr } = await adminService
        .from("emails")
        .insert([
          {
            message_id: `<e2e-auto-${runId}@example.com>`,
            student_id: studentId,
            application_id: appId,
            matched_by: "application_email",
            sender: "admissions@univ-e2e.fr",
            subject: `Décision favorable ${runId}`,
            body_text: "Votre dossier est accepté.",
            summary: "La candidature a été acceptée par l'université.",
            category: "acceptance",
            confidence: 0.96,
            model_used: "fake/claude-haiku-5-5",
            review_status: "auto_applied",
            ai_status: "done",
            proposed_changes: [],
            received_at: new Date().toISOString(),
            is_restricted: false,
          },
          {
            message_id: `<e2e-tocheck-${runId}@example.com>`,
            student_id: studentId,
            application_id: appId,
            matched_by: "application_email",
            sender: "scolarite@univ-e2e.fr",
            subject: `Pièce complémentaire ${runId}`,
            body_text: "Merci d'envoyer votre attestation B2.",
            summary: "Demande possible de certificat de langue B2.",
            category: "documents_requested",
            confidence: 0.68,
            model_used: "fake/claude-haiku-5-5",
            review_status: "to_check",
            ai_status: "done",
            proposed_changes: [
              {
                kind: "task_documents",
                applicationId: appId,
                targetStatus: null,
                title: `Envoyer attestation B2 (${runId})`,
                dueDate: "2027-05-10",
                documentCodes: ["language_certificate"],
                amountMinor: null,
                currency: null,
                note: null,
              },
            ],
            received_at: new Date(Date.now() - 60_000).toISOString(),
            is_restricted: false,
          },
        ])
        .select("id");
      if (eErr || !insertedEmails || insertedEmails.length < 2) {
        throw new Error(`Failed creating emails: ${eErr?.message}`);
      }
      const autoEmailId = insertedEmails[0].id;
      emailIds.push(insertedEmails[0].id, insertedEmails[1].id);

      await adminService.from("email_ai_changes").insert({
        email_id: autoEmailId,
        student_id: studentId,
        entity: "applications",
        entity_id: appId,
        field: "status",
        before_value: "submitted",
        after_value: "accepted",
        confidence: 0.96,
        model: "fake/claude-haiku-5-5",
        applied_by: "ai",
      });

      await adminService.from("notifications").insert({
        user_id: empId,
        student_id: studentId,
        email_id: autoEmailId,
        type: "email_auto_applied",
        title: `Mise à jour automatique par IA : Amira ${studentLast}`,
        body: "La candidature a été acceptée.",
        link: `/students/${studentId}?tab=emails`,
        is_important: true,
        dedupe_key: `e2e:${runId}:notif`,
      });

      const remRes = await request.post("/api/jobs/reminders");
      expect(remRes.status()).toBeGreaterThanOrEqual(401);

      const page = await empContext.newPage();
      await page.goto("/fr/login");
      await page.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await page.getByLabel(/Mot de passe/i).fill(password);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard");

      const bellButton = page.getByRole("button", { name: /Notifications \(1 non lues\)/i });
      await expect(bellButton).toBeVisible();
      await bellButton.click();
      await expect(page.getByText(`Mise à jour automatique par IA : Amira ${studentLast}`).filter({ visible: true })).toBeVisible();
      await page.getByRole("button", { name: /Tout marquer lu/i }).click();
      await expect(page.getByRole("button", { name: /Notifications \(0 non lues\)/i })).toBeVisible();

      await page.goto(`/fr/students/${studentId}?tab=emails`);
      await page.locator("[data-slot='email-list']:visible").getByRole("button", { name: `Décision favorable ${runId}` }).click();
      const emailPane = page.locator("[data-slot='email-pane']:visible");
      await expect(emailPane.getByRole("heading", { name: `Décision favorable ${runId}` })).toBeVisible();
      await expect(emailPane.getByText("Candidature passée de « Soumise » à « Acceptée »").filter({ visible: true })).toBeVisible();
      await expect(emailPane.getByText("Fait par l’IA").filter({ visible: true }).first()).toBeVisible();
      await emailPane.getByRole("button", { name: /Annuler/i }).click();
      await expect(page.getByText("Modification annulée et état précédent restauré.", { exact: true }).filter({ visible: true })).toBeVisible();

      await page.goto(`/fr/students/${studentId}?tab=applications`);
      await expect(page.getByText("Soumise", { exact: true }).filter({ visible: true }).first()).toBeVisible();

      await page.goto("/fr/emails/to-check");
      const checkCard = page.locator("[data-slot='card']", { hasText: `Pièce complémentaire ${runId}` }).first();
      await expect(checkCard).toBeVisible();
      await checkCard.getByRole("button", { name: /Accepter/i }).click();
      await expect(page.getByText("Actions appliquées au dossier.", { exact: true }).filter({ visible: true })).toBeVisible();

      await page.goto(`/fr/students/${studentId}`);
      await expect(page.getByRole("button", { name: `Envoyer attestation B2 (${runId})` })).toBeVisible();
    } finally {
      await empContext.close();
      if (empId) await adminService.from("notifications").delete().eq("user_id", empId);
      if (studentId) {
        await adminService.from("student_tasks").delete().eq("student_id", studentId);
        await adminService.from("email_ai_changes").delete().eq("student_id", studentId);
      }
      if (emailIds.length > 0) await adminService.from("emails").delete().in("id", emailIds);
      if (appId) await adminService.from("applications").delete().eq("id", appId);
      if (studentId) await adminService.from("students").delete().eq("id", studentId);
      if (uniId) {
        const delU = await adminService.from("universities").delete().eq("id", uniId);
        if (delU.error) throw new Error(delU.error.message);
      }
      if (empId) {
        await adminService.from("profiles").delete().eq("id", empId);
        await adminService.auth.admin.deleteUser(empId);
      }
    }
  });
});
