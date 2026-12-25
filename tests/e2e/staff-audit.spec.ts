import { type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import type { Database } from "../../src/lib/supabase/database.types";
import {
  createServiceClient,
  seedEmployeeStudentAndPassportChange,
} from "./helpers/staff-audit-setup";

test.describe("Module 5: staff management & audit trail", () => {
  const runId = Date.now();
  let adminService: SupabaseClient<Database>;
  let adminId = "";
  const adminEmail = `e2e-admin-${runId}@example.com`;
  const adminPassword = `Admin!${runId}Pass`;
  const empName = `Amine E2E ${runId}`;
  const empEmail = `e2e-emp-${runId}@example.com`;
  const empNewPassword = `EmpNew!${runId}Pass`;
  let createdEmpId = "";
  const createdStudentIds: string[] = [];

  test.beforeAll(async () => {
    adminService = createServiceClient();
    const { data, error } = await adminService.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`Failed creating E2E admin: ${error?.message}`);
    }
    adminId = data.user.id;
    const { error: profErr } = await adminService.from("profiles").insert({
      id: adminId,
      full_name: "E2E Director",
      role: "admin",
      is_active: true,
      must_change_password: false,
    });
    if (profErr) {
      throw new Error(`Failed creating E2E admin profile: ${profErr.message}`);
    }
  });

  test.afterAll(async () => {
    if (createdStudentIds.length > 0) {
      await adminService.from("students").delete().in("id", createdStudentIds);
    }
    if (!createdEmpId) {
      const { data } = await adminService.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      createdEmpId = data?.users.find((u) => u.email === empEmail)?.id ?? "";
    }
    if (createdEmpId) await adminService.auth.admin.deleteUser(createdEmpId);
    if (adminId) await adminService.auth.admin.deleteUser(adminId);
  });

  test("full lifecycle: create staff, forced password change, employee audit history, reassign & disable", async ({
    browser,
  }) => {
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();

    await adminPage.goto("/en/login");
    await adminPage.getByLabel("Email address").fill(adminEmail);
    await adminPage.getByLabel("Password").fill(adminPassword);
    await adminPage.getByRole("button", { name: "Sign in" }).click();
    await adminPage.waitForURL("**/en/dashboard");

    await adminPage.getByRole("link", { name: "Staff" }).click();
    await adminPage.waitForURL("**/en/staff");
    await expect(adminPage.getByRole("heading", { name: "Staff" })).toBeVisible();

    await adminPage.getByRole("button", { name: "Add employee" }).click();
    await adminPage.getByLabel(/Full name/i).fill(empName);
    await adminPage.getByLabel(/Email address/i).fill(empEmail);
    await adminPage.getByRole("button", { name: "Create account" }).click();

    const tempPwdEl = adminPage.getByTestId("temporary-password-value");
    await expect(tempPwdEl).toBeVisible();
    const tempPassword = (await tempPwdEl.textContent())?.trim() ?? "";
    expect(tempPassword.length).toBeGreaterThanOrEqual(12);
    await adminPage.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
    await expect(adminPage.getByRole("link", { name: empName })).toBeVisible();

    const { data: usersList } = await adminService.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    createdEmpId = usersList?.users.find((u) => u.email === empEmail)?.id ?? "";
    expect(createdEmpId).not.toBe("");

    const empContext = await browser.newContext();
    const empPage = await empContext.newPage();
    await empPage.goto("/en/login");
    await empPage.getByLabel("Email address").fill(empEmail);
    await empPage.getByLabel("Password").fill(tempPassword);
    await empPage.getByRole("button", { name: "Sign in" }).click();
    await empPage.waitForURL("**/en/change-password");

    await empPage.getByLabel("New password").fill(empNewPassword);
    await empPage.getByLabel("Confirm password").fill(empNewPassword);
    await empPage.getByRole("button", { name: "Save password" }).click();
    await empPage.waitForURL("**/en/dashboard");

    await expect(empPage.getByRole("link", { name: "Staff" })).toHaveCount(0);
    await empPage.goto("/en/staff");
    await expect(empPage.getByText("Access denied").filter({ visible: true })).toBeVisible();
    await expect(empPage.getByRole("heading", { name: "Staff" })).toHaveCount(0);
    await empPage.goto("/en");

    const studentId = await seedEmployeeStudentAndPassportChange({
      adminService,
      empId: createdEmpId,
      empEmail,
      empPassword: empNewPassword,
    });
    createdStudentIds.push(studentId);

    await adminPage.goto(`/en/staff/${createdEmpId}?tab=history`);
    const docStatusCard = adminPage
      .locator("li", { hasText: `${empName} changed Passport of Seif Trabelsi:` })
      .filter({ hasText: "Validated" })
      .first();
    await expect(docStatusCard).toBeVisible();
    await expect(docStatusCard.getByText("Received").filter({ visible: true })).toBeVisible();
    await expect(docStatusCard.getByText("Validated").filter({ visible: true })).toBeVisible();
    await expect(adminPage.getByText("••••11").filter({ visible: true }).first()).toBeVisible();
    await expect(adminPage.getByText("••••99").filter({ visible: true }).first()).toBeVisible();

    const bodyText = await adminPage.locator("body").innerText();
    expect(bodyText).not.toContain("PASSPORT_E2E_1111");
    expect(bodyText).not.toContain("PASSPORT_E2E_9999");

    await adminPage.goto(`/fr/staff/${createdEmpId}?tab=history`);
    await expect(
      adminPage
        .locator("li", { hasText: `${empName} a modifié Passeport de Seif Trabelsi` })
        .filter({ hasText: "Validé" })
        .first(),
    ).toBeVisible();

    await adminPage.setViewportSize({ width: 360, height: 800 });
    await adminPage.goto(`/ar/staff/${createdEmpId}?tab=history`);
    await expect(adminPage.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(adminPage.getByText("جواز السفر").filter({ visible: true }).first()).toBeVisible();
    const overflow = await adminPage.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await adminPage.setViewportSize({ width: 1280, height: 800 });
    await adminPage.goto("/en/staff");
    await adminPage.getByRole("button", { name: `Disable ${empName}` }).first().click();
    await expect(adminPage.getByText(/currently has 1 assigned student/i).filter({ visible: true })).toBeVisible();
    await adminPage.getByRole("combobox", { name: /Reassign students to/i }).click();
    await adminPage.getByRole("option", { name: "E2E Director" }).click();
    await adminPage.getByRole("button", { name: "Reassign and disable" }).click();
    await expect(adminPage.getByRole("dialog")).toHaveCount(0);
    await expect(
      adminPage.locator("tr, article, li, div").filter({ hasText: empName }).getByText("Disabled", { exact: true }).filter({ visible: true }).first(),
    ).toBeVisible();

    const { data: reassigned } = await adminService
      .from("students")
      .select("assigned_to")
      .eq("id", studentId)
      .single();
    expect(reassigned?.assigned_to).toBe(adminId);

    await empPage.reload();
    await empPage.waitForURL("**/en/login");

    await empContext.close();
    await adminContext.close();
  });
});
