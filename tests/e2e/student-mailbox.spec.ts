import crypto from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const sb = createServiceClient();
const runId = Date.now();
const password = `Mailbox!${crypto.randomBytes(6).toString("hex")}`;
const staffEmail = `e2e-mailbox-${runId}@example.com`;
let staffId = "";
let studentId = "";
let emailIds: string[] = [];

const subjectOf = (n: number) => `Message ${String(n).padStart(2, "0")} ${runId}`;
const list = (page: Page) => page.locator("[data-slot='email-list']:visible");
const pane = (page: Page) => page.locator("[data-slot='email-pane']:visible");
const row = (page: Page, n: number) => list(page).getByRole("button", { name: subjectOf(n) });

test.beforeAll(async () => {
  const [country, level] = await Promise.all([
    sb.from("countries").select("id").eq("code", "fr").single(),
    sb.from("levels").select("id").eq("code", "master").single(),
  ]);
  const { data: created, error } = await sb.auth.admin.createUser({ email: staffEmail, password, email_confirm: true });
  if (error || !created.user) throw new Error(`Cannot create the test user: ${error?.message}`);
  staffId = created.user.id;
  await sb.from("profiles").insert({ id: staffId, full_name: "Mailbox E2E", role: "employee", is_active: true, must_change_password: false });
  const { data: student } = await sb
    .from("students")
    .insert({ first_name: "Lina", last_name: `Mailbox_${runId}`, country_id: country.data!.id, level_id: level.data!.id, created_by: staffId, assigned_to: staffId })
    .select("id")
    .single();
  studentId = student!.id;
});

test.beforeEach(async ({ page }) => {
  const { data: emails, error } = await sb
    .from("emails")
    .insert(
      Array.from({ length: 23 }, (_, i) => ({
        message_id: `<mailbox-${runId}-${i + 1}-${crypto.randomUUID()}@example.org>`,
        student_id: studentId,
        matched_by: "application_email:to",
        sender: "admissions@univ.example",
        sender_name: "Admissions",
        subject: subjectOf(i + 1),
        received_at: new Date(Date.now() - (i + 1) * 3_600_000).toISOString(),
        body_text: `Texte du message ${i + 1}, le 2027-03-10.`,
        attachments: [],
        is_restricted: false,
        ai_status: "done",
        review_status: "auto_applied",
        category: "documents_requested",
        summary: "Réponse attendue avant le 2027-03-10.",
      })),
    )
    .select("id, subject");
  if (error) throw new Error(`Cannot create the test emails: ${error.message}`);
  emailIds = emails.map((e) => e.id);
  await sb.from("student_tasks").insert({
    student_id: studentId,
    source_email_id: emails.find((e) => e.subject === subjectOf(22))!.id,
    title: `Envoyer les pièces ${runId}`,
    task_type: "documents_requested",
    created_by_ai: true,
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/fr/login");
  await page.getByLabel(/Adresse e-mail/i).fill(staffEmail);
  await page.getByLabel(/Mot de passe/i).fill(password);
  await page.getByRole("button", { name: /Se connecter/i }).click();
  await page.waitForURL("**/fr/dashboard");
  await page.goto(`/fr/students/${studentId}?tab=emails`);
  await expect(row(page, 1)).toBeVisible();
});

test.afterEach(async () => {
  await sb.from("student_tasks").delete().eq("student_id", studentId);
  if (emailIds.length > 0) await sb.from("emails").delete().in("id", emailIds);
  emailIds = [];
});

test.afterAll(async () => {
  if (studentId) await sb.from("students").delete().eq("id", studentId);
  if (staffId) {
    await sb.from("profiles").delete().eq("id", staffId);
    await sb.auth.admin.deleteUser(staffId);
  }
});

/** Holds every server action for a while, as a slow connection would; returns how many were sent. */
async function slowActions(page: Page, outcome: "continue" | "abort", delayMs: number) {
  const sent = { count: 0 };
  await page.route("**/students/**", async (route) => {
    if (!route.request().headers()["next-action"]) return route.continue();
    sent.count += 1;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return outcome === "abort" ? route.abort() : route.continue();
  });
  return sent;
}

test("marking as read shows at once on a slow connection, is sent once and survives a reload", async ({ page }) => {
  await expect(page.getByText("23 non lus", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  const sent = await slowActions(page, "continue", 3000);

  await pane(page).getByRole("button", { name: "Marquer comme lu", exact: true }).click();
  await expect(page.getByText("22 non lus", { exact: true }).filter({ visible: true }).first()).toBeVisible({ timeout: 800 });
  await expect(pane(page).getByText("Lu", { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 800 });

  // A second click while the first is being saved must not send the opposite change.
  await pane(page).getByRole("button", { name: "Marquer comme non lu", exact: true }).click();
  await expect(page.getByText("E-mail marqué comme lu.", { exact: true })).toBeAttached();
  expect(sent.count).toBe(1);

  await page.reload();
  await expect(page.getByText("22 non lus", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(pane(page).getByRole("button", { name: "Marquer comme non lu", exact: true })).toBeVisible();
});

test("a failed save puts the email back to unread and says so", async ({ page }) => {
  await slowActions(page, "abort", 500);
  await pane(page).getByRole("button", { name: "Marquer comme lu", exact: true }).click();
  await expect(page.getByText("22 non lus", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Le changement n’a pas été enregistré.", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("23 non lus", { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("mark all as read covers the other pages and can be undone", async ({ page }) => {
  await page.getByRole("button", { name: "Tout marquer comme lu" }).click();
  await expect(page.getByText("Tout lu", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.getByText("23 non lus", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect.poll(async () => {
    const { count } = await sb.from("email_reads").select("id", { count: "exact", head: true }).in("email_id", emailIds);
    return count;
  }).toBe(0);
});

test("filters, pages, links and tabs work from the URL", async ({ page }) => {
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(row(page, 21)).toBeVisible();
  await expect(page).toHaveURL(/page=2/);
  await page.reload();
  await expect(row(page, 23)).toBeVisible();

  await page.getByRole("button", { name: "À faire" }).click();
  await expect(list(page).getByRole("button")).toHaveCount(1);
  await expect(row(page, 22)).toBeVisible();

  await page.getByRole("tab", { name: "Candidature (Dossier)" }).click();
  await page.getByRole("link", { name: "Voir l’e-mail source" }).click();
  await expect(page.getByRole("tab", { name: /E-mails/ })).toHaveAttribute("data-state", "active");
  await expect(pane(page).getByRole("heading", { name: subjectOf(22) })).toBeVisible();
  await expect(pane(page).getByText("Réponse attendue avant le 10 mars 2027.").filter({ visible: true })).toBeVisible();
  await expect(pane(page).getByText("Texte du message 22, le 2027-03-10.").filter({ visible: true })).toBeVisible();

  // Opened on purpose and kept on screen: it becomes read without a click.
  await expect(page.getByText("22 non lus", { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("on a phone the email replaces the list and Back returns to it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pane(page)).toBeHidden();
  await row(page, 3).click();
  await expect(pane(page).getByRole("heading", { name: subjectOf(3) })).toBeFocused();
  await expect(list(page)).toBeHidden();
  await page.goBack();
  await expect(row(page, 3)).toBeFocused();
  await row(page, 4).click();
  await page.getByRole("button", { name: "Retour à la liste" }).click();
  await expect(row(page, 4)).toBeFocused();
});
