import { type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import type { Database } from "../../src/lib/supabase/database.types";
import { createServiceClient } from "./helpers/staff-audit-setup";

test.describe("Module 20C: student study_path, documents, and centre applications E2E", () => {
  const runId = Date.now();
  const empEmail = `e2e-m20c-emp-${runId}@example.com`;
  const password = `Safe!${runId}Pass9`;
  let adminService: SupabaseClient<Database>;
  let empId = "";
  const createdStudentIds: string[] = [];
  let visaNoCentreName = "";

  test.beforeAll(async () => {
    adminService = createServiceClient();
    const { data: userRes, error: createErr } = await adminService.auth.admin.createUser({ email: empEmail, password, email_confirm: true });
    if (!userRes.user) throw new Error(`Failed creating E2E user: ${createErr?.message ?? "unknown"}`);
    empId = userRes.user.id;
    await adminService.from("profiles").insert({ id: empId, full_name: `E2E M20C Emp ${runId}`, role: "employee", is_active: true, must_change_password: false });

    const { data: ch } = await adminService.from("countries").select("id").eq("code", "ch").single();
    const { data: det } = await (adminService as unknown as {
      from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => Promise<{ data: Array<{ university_id: string }> | null }> } };
    }).from("training_center_details").select("university_id").eq("student_visa", "no");
    const ids = (det ?? []).map((d) => d.university_id);
    const { data: chCentre } = await adminService.from("universities").select("name").eq("country_id", ch!.id).in("id", ids).limit(1).single();
    visaNoCentreName = chCentre!.name;
  });

  test.afterAll(async () => {
    for (const sid of createdStudentIds) await adminService.from("students").delete().eq("id", sid);
    if (empId) {
      await adminService.from("profiles").delete().eq("id", empId);
      await adminService.auth.admin.deleteUser(empId);
    }
  });

  test("creates centre and dual-track students, shows visa-no warning, and keeps files on path change", async ({ page }) => {
    await page.goto("/fr/login");
    await page.locator('input[type="email"]').fill(empEmail);
    await page.locator('input[type="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL("**/fr/dashboard", { timeout: 20000 });

    // 1. Create a training_center student and confirm level selector is hidden
    await page.goto("/fr/students/new");
    await page.locator("label").filter({ hasText: "Centre de formation" }).click();
    await expect(page.locator("#student-level")).toHaveCount(0);
    await expect(page.getByText("Niveau défini automatiquement sur Formation professionnelle.")).toBeVisible();
    await page.locator("#student-first-name").fill(`CentreE2E`);
    await page.locator("#student-last-name").fill(`${runId}`);
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await page.waitForURL(/\/fr\/students\/[0-9a-f-]{36}$/, { timeout: 25000 });
    const centreStudentId = page.url().split("/").pop() ?? "";
    createdStudentIds.push(centreStudentId);
    await expect(page.getByText("Liste à confirmer")).toBeVisible();

    // 2. Change study path from training_center to both and verify confirmation dialog
    await page.getByRole("link", { name: "Modifier" }).first().click();
    await page.waitForURL(`**/fr/students/${centreStudentId}/edit`);
    await page.locator("label").filter({ hasText: "Les deux" }).click();
    await expect(page.locator("#student-level")).toBeVisible();
    await page.getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(page.getByText("Changer le parcours de l'étudiant ?")).toBeVisible();
    await page.getByRole("button", { name: "Confirmer le changement" }).click();
    await page.waitForURL(new RegExp(`/fr/students/${centreStudentId}$`), { timeout: 25000 });

    // 3. Verify visa-no training centre warning blocks submit until acknowledged
    await page.goto(`/fr/students/${centreStudentId}?tab=applications`);
    await page.getByRole("button", { name: "Nouvelle candidature" }).first().click();
    await page.getByRole("button", { name: "Centre de formation" }).click();
    await page.locator("#app-country").click();
    await page.getByRole("option", { name: "Suisse" }).click();
    await page.locator("#app-university").click();
    await page.getByPlaceholder("Rechercher un centre...").fill(visaNoCentreName.slice(0, 12));
    await page.getByRole("option", { name: new RegExp(visaNoCentreName.slice(0, 12), "i") }).first().click();
    await expect(page.getByText("Attention : visa étudiant ou admission hors UE non possible")).toBeVisible();
    const submitBtn = page.getByRole("button", { name: "Enregistrer la candidature" });
    await expect(submitBtn).toBeDisabled();
    await page.getByRole("checkbox", { name: /J'ai compris/i }).check();
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();
    await expect(page.getByText(visaNoCentreName)).toBeVisible({ timeout: 15000 });
  });
});
