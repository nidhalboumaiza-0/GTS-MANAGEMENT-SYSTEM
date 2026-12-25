import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createUser(opts: {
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
  if (error || !data.user) throw new Error(`Failed creating E2E user: ${error?.message}`);
  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: opts.fullName,
    role: opts.role,
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(`Failed creating E2E profile: ${profErr.message}`);
  }
  return data.user.id;
}

test.describe("Module 14: email inbox sync, student Emails tab, and admin queues", () => {
  test("student views Emails tab & read state, employee is blocked from admin queues, admin syncs & assigns unmatched email", async ({
    browser,
    request,
  }) => {
    const runId = Date.now();
    const adminEmail = `e2e-mail-admin-${runId}@example.com`;
    const empEmail = `e2e-mail-emp-${runId}@example.com`;
    const password = `MailPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();

    const [countryRes, levelRes] = await Promise.all([
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "master").single(),
    ]);

    const adminId = await createUser({ email: adminEmail, password, fullName: "Mail Admin E2E", role: "admin" });
    const empId = await createUser({ email: empEmail, password, fullName: "Mail Emp E2E", role: "employee" });

    const studentLast = `EmailE2E_${runId}`;
    const { data: studentRow } = await adminService
      .from("students")
      .insert({
        first_name: "Nour",
        last_name: studentLast,
        name_ar: "نور بن علي",
        application_email: `nour-${runId}@example.com`,
        country_id: countryRes.data!.id,
        level_id: levelRes.data!.id,
        created_by: empId,
        assigned_to: empId,
      })
      .select("id")
      .single();
    const studentId = studentRow!.id;

    const msgPrefix = `e2e-mod14-${runId}`;
    const { data: insertedEmails } = await adminService
      .from("emails")
      .insert([
        {
          message_id: `<${msgPrefix}-matched@campusfrance.org>`,
          student_id: studentId,
          matched_by: "application_email:x-forwarded-for",
          sender: "ne-pas-repondre@campusfrance.org",
          sender_name: "Campus France",
          subject: `Convocation entretien ${runId}`,
          received_at: new Date().toISOString(),
          body_text: `Bonjour Nour, lien : https://pastel.diplomatie.gouv.fr/dossier-${runId}`,
          attachments: [{ name: "convocation.pdf", contentType: "application/pdf", size: 2048, part: "2" }],
          is_restricted: false,
          ai_status: "pending",
        },
        {
          message_id: `<${msgPrefix}-unmatched@sorbonne.fr>`,
          student_id: null,
          sender: "scolarite@sorbonne-universite.fr",
          sender_name: "Sorbonne",
          subject: `Dossier à vérifier ${runId}`,
          received_at: new Date().toISOString(),
          body_text: `Merci de compléter votre inscription ${runId}.`,
          attachments: [],
          is_restricted: false,
          ai_status: "pending",
        },
        {
          message_id: `<${msgPrefix}-restricted@google.com>`,
          student_id: null,
          sender: "forwarding-noreply@google.com",
          sender_name: "Gmail Forwarding",
          subject: `Gmail Forwarding Confirmation ${runId}`,
          received_at: new Date().toISOString(),
          body_text: `Confirmation code: 992817-${runId}`,
          attachments: [],
          is_restricted: true,
          ai_status: "skipped",
        },
      ])
      .select("id");
    const emailIds = (insertedEmails ?? []).map((e) => e.id);

    const empContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      // 1. /api/jobs/sync refuses unauthenticated requests
      const jobRes = await request.post("/api/jobs/sync");
      expect(jobRes.status()).toBeGreaterThanOrEqual(401);

      // 2. Employee is denied /emails and /config/inbox, reads matched email on student Emails tab
      const empPage = await empContext.newPage();
      await empPage.goto("/fr/login");
      await empPage.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await empPage.getByLabel(/Mot de passe/i).fill(password);
      await empPage.getByRole("button", { name: /Se connecter/i }).click();
      await empPage.waitForURL("**/fr/dashboard");

      await empPage.goto("/fr/emails");
      await expect(empPage.getByText(/Accès refusé/i).filter({ visible: true })).toBeVisible();
      await empPage.goto("/fr/config/inbox");
      await expect(empPage.getByText(/Accès refusé/i).filter({ visible: true })).toBeVisible();

      await empPage.goto(`/fr/students/${studentId}?tab=emails`);
      const emailPane = empPage.locator("[data-slot='email-pane']:visible");
      await expect(emailPane.getByRole("heading", { name: `Convocation entretien ${runId}` })).toBeVisible();
      await expect(emailPane.getByText("convocation.pdf").filter({ visible: true })).toBeVisible();
      await expect(empPage.getByText("1 non lu", { exact: true }).filter({ visible: true }).first()).toBeVisible();

      await emailPane.getByRole("button", { name: "Marquer comme lu", exact: true }).click();
      await expect(empPage.getByText("Tout lu", { exact: true }).filter({ visible: true })).toBeVisible();

      // 3. Admin checks /config/inbox ("Inbox not configured") + triggers sync
      const adminPage = await adminContext.newPage();
      await adminPage.goto("/fr/login");
      await adminPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await adminPage.getByLabel(/Mot de passe/i).fill(password);
      await adminPage.getByRole("button", { name: /Se connecter/i }).click();
      await adminPage.waitForURL("**/fr/dashboard");

      await adminPage.goto("/fr/config/inbox");
      await expect(adminPage.locator("#main-content").getByText(/Boîte non configurée/i).filter({ visible: true }).first()).toBeVisible();
      await adminPage.getByRole("button", { name: /Synchroniser maintenant/i }).click();
      await expect(adminPage.getByText("Non configurée").filter({ visible: true }).first()).toBeVisible();

      // 4. Admin opens /emails -> inspects restricted code, assigns unmatched email to student
      await adminPage.goto("/fr/emails?tab=restricted");
      await expect(adminPage.getByText(`992817-${runId}`).filter({ visible: true })).toBeVisible();

      await adminPage.goto("/ar/emails");
      await expect(adminPage.locator("html")).toHaveAttribute("dir", "rtl");

      await adminPage.goto("/fr/emails?tab=unmatched");
      const unmatchedCard = adminPage.locator("[data-slot='card']", { hasText: `Dossier à vérifier ${runId}` }).first();
      await expect(unmatchedCard).toBeVisible();
      await unmatchedCard.getByRole("button", { name: /Assigner à un étudiant/i }).click();

      await adminPage.locator("#assign-student-search").fill(studentLast);
      const targetRow = adminPage.getByRole("dialog").getByRole("listitem").filter({ hasText: `Nour ${studentLast}` });
      await expect(targetRow).toBeVisible();
      await targetRow.getByRole("button", { name: /^Assigner$/i }).click();
      await expect(adminPage.getByText("E-mail assigné au dossier de l'étudiant.", { exact: true }).filter({ visible: true })).toBeVisible();

      await empPage.goto(`/fr/students/${studentId}?tab=emails`);
      await expect(empPage.locator("[data-slot='email-list']:visible").getByText(`Dossier à vérifier ${runId}`).filter({ visible: true })).toBeVisible();
    } finally {
      await empContext.close();
      await adminContext.close();
      if (emailIds.length > 0) await adminService.from("emails").delete().in("id", emailIds);
      await adminService.from("sync_runs").delete().eq("triggered_by", adminId);
      await adminService.from("activity_log").delete().eq("actor_id", adminId).in("action", ["email_assigned", "email_sync_run"]);
      await adminService.from("students").delete().eq("id", studentId);
      await adminService.from("profiles").delete().in("id", [adminId, empId]);
      await adminService.auth.admin.deleteUser(adminId);
      await adminService.auth.admin.deleteUser(empId);
    }
  });
});
