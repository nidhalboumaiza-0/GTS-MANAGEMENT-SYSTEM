import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const TINY_PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n", "utf8");

test.describe("Module 8D: visa and scholarship files + passport reuse + Explorer", () => {
  test("employee creates visa & scholarship files, uploads passport once, reuses it across files, and checks Explorer", async ({
    browser,
  }) => {
    const runId = Date.now();
    const empEmail = `e2e-vs-emp-${runId}@example.com`;
    const password = `VsPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();

    const { data: userRes } = await adminService.auth.admin.createUser({
      email: empEmail,
      password,
      email_confirm: true,
    });
    const empId = userRes.user!.id;
    await adminService.from("profiles").insert({
      id: empId,
      full_name: "Visa Scholarship Emp",
      role: "employee",
      is_active: true,
      must_change_password: false,
    });

    const { data: france } = await adminService.from("countries").select("id").eq("code", "fr").single();
    const { data: master } = await adminService.from("levels").select("id").eq("code", "master").single();
    const { data: student } = await adminService
      .from("students")
      .insert({
        first_name: "Salma",
        last_name: `Mod8d${runId}`,
        country_id: france!.id,
        level_id: master!.id,
        created_by: empId,
        assigned_to: empId,
      })
      .select("id")
      .single();

    // Ensure at least one active France scholarship requires a Passport for reuse verification
    const { data: eiffel } = await adminService
      .from("scholarships")
      .select("id")
      .ilike("name", "%Eiffel%")
      .limit(1)
      .single();

    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await page.goto("/en/login");
      await page.getByLabel("Email").fill(empEmail);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL("**/en/dashboard");

      // 1. Open Student File & upload Passport once inside Application file
      await page.goto(`/en/students/${student!.id}`);
      await expect(page.getByText("0/4").filter({ visible: true }).first()).toBeVisible();
      const passportCard = page.getByTestId("checklist-doc-passport");
      await passportCard.locator('input[type="file"]').first().setInputFiles({
        name: "passport.pdf",
        mimeType: "application/pdf",
        buffer: TINY_PDF_BYTES,
      });
      await expect(passportCard.getByText("Received").filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });

      // 2. Switch to Visa tab & create France Long-stay Visa file, then reuse Passport in 1 click
      await page.getByRole("tab", { name: /Visa/i }).click();
      await page.getByTestId("open-create-visa-file").click();
      await page.getByTestId("confirm-create-visa-file").click();
      const visaSection = page.getByTestId("visa-file-long_stay_student");
      await expect(visaSection).toBeVisible({ timeout: 30_000 });
      await visaSection.getByTestId("reuse-doc-passport").click();
      await expect(visaSection.getByTestId("checklist-doc-passport").getByText("Reused").filter({ visible: true })).toBeVisible({
        timeout: 30_000,
      });

      // 3. Switch to Scholarships tab & create Eiffel Scholarship file, reuse Passport in 1 click
      await page.getByRole("tab", { name: /Scholarships/i }).click();
      await page.getByTestId("open-add-scholarship-file").click();
      await page.getByTestId("scholarship-select").click();
      await page.getByRole("option", { name: /Eiffel/i }).first().click();
      await page.getByTestId("confirm-add-scholarship-file").click();

      const schSection = page.getByTestId(`scholarship-file-${eiffel!.id}`);
      await expect(schSection).toBeVisible({ timeout: 30_000 });
      await schSection.getByTestId("reuse-doc-passport").click();
      await expect(schSection.getByTestId("checklist-doc-passport").getByText("Reused").filter({ visible: true })).toBeVisible({
        timeout: 30_000,
      });

      // 4. Verify Explorer Visa Guide & Country Scholarships tab
      await page.goto("/en/universities/country/fr/visa");
      await expect(page.locator("#main-content").getByText(/Deadlines and amounts change every year/i).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText("Long-stay student visa").filter({ visible: true }).first()).toBeVisible();

      await page.goto("/en/universities/country/fr?tab=scholarships");
      await expect(page.getByText(/France Excellence Eiffel/i).filter({ visible: true }).first()).toBeVisible();
    } finally {
      await context.close();
      await adminService.from("students").delete().eq("id", student!.id);
      await adminService.from("activity_log").delete().eq("actor_id", empId);
      await adminService.from("profiles").delete().eq("id", empId);
      await adminService.auth.admin.deleteUser(empId);
    }
  });
});
