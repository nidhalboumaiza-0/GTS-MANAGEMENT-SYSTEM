import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import type { Database } from "../../src/lib/supabase/database.types";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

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
    adminService = createClient<Database>(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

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
      await adminService
        .from("students")
        .delete()
        .in("id", createdStudentIds);
    }
    if (!createdEmpId) {
      const { data: usersList } = await adminService.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      createdEmpId =
        usersList?.users.find((u) => u.email === empEmail)?.id ?? "";
    }
    if (createdEmpId) {
      await adminService.auth.admin.deleteUser(createdEmpId);
    }
    if (adminId) {
      await adminService.auth.admin.deleteUser(adminId);
    }
  });

  test("full lifecycle: create staff, forced password change, employee audit history, reassign & disable", async ({
    browser,
  }) => {
    // 1. Admin logs in and navigates to /en/staff
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();

    await adminPage.goto("/en/login");
    await adminPage.getByLabel("Email address").fill(adminEmail);
    await adminPage.getByLabel("Password").fill(adminPassword);
    await adminPage.getByRole("button", { name: "Sign in" }).click();
    await adminPage.waitForURL("**/en");

    await adminPage.getByRole("link", { name: "Staff" }).click();
    await adminPage.waitForURL("**/en/staff");
    await expect(adminPage.getByRole("heading", { name: "Staff" })).toBeVisible();

    // 2. Admin creates an employee and receives a one-time temporary password
    await adminPage.getByRole("button", { name: "Add employee" }).click();
    await adminPage.getByLabel(/Full name/i).fill(empName);
    await adminPage.getByLabel(/Email address/i).fill(empEmail);
    await adminPage.getByRole("button", { name: "Create account" }).click();

    const tempPwdEl = adminPage.getByTestId("temporary-password-value");
    await expect(tempPwdEl).toBeVisible();
    const tempPassword = (await tempPwdEl.textContent())?.trim() ?? "";
    expect(tempPassword.length).toBeGreaterThanOrEqual(12);
    await adminPage
      .getByRole("dialog")
      .getByRole("button", { name: "Close" })
      .first()
      .click();

    await expect(
      adminPage.getByRole("link", { name: empName }),
    ).toBeVisible();

    // Look up created employee id
    const { data: usersList } = await adminService.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    createdEmpId =
      usersList?.users.find((u) => u.email === empEmail)?.id ?? "";
    expect(createdEmpId).not.toBe("");

    // 3. Employee logs in for the first time -> forced to /en/change-password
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
    await empPage.waitForURL("**/en");

    // Employee must NOT see Staff nav link and is refused on /en/staff
    await expect(empPage.getByRole("link", { name: "Staff" })).toHaveCount(0);
    await empPage.goto("/en/staff");
    await expect(empPage.getByText("Access denied")).toBeVisible();
    await expect(empPage.getByRole("heading", { name: "Staff" })).toHaveCount(0);
    await empPage.goto("/en");

    // 4. Employee creates/updates a student & changes passport status via Supabase session
    const empSupabase = createClient<Database>(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await empSupabase.auth.signInWithPassword({
      email: empEmail,
      password: empNewPassword,
    });

    const [{ data: countries }, { data: levels }] = await Promise.all([
      adminService.from("countries").select("id, code"),
      adminService.from("levels").select("id, code"),
    ]);
    const franceId = countries?.find((c) => c.code === "fr")?.id ?? "";
    const licenceId = levels?.find((l) => l.code === "licence")?.id ?? "";

    const { data: student, error: studErr } = await empSupabase
      .from("students")
      .insert({
        first_name: "Seif",
        last_name: "Trabelsi",
        passport_number: "PASSPORT_E2E_1111",
        country_id: franceId,
        level_id: licenceId,
        created_by: createdEmpId,
        assigned_to: createdEmpId,
      })
      .select("id")
      .single();
    expect(studErr).toBeNull();
    createdStudentIds.push(student!.id);

    const { error: updErr } = await empSupabase
      .from("students")
      .update({ passport_number: "PASSPORT_E2E_9999" })
      .eq("id", student!.id);
    expect(updErr).toBeNull();

    // Update Passport document received -> validated
    const { data: docs } = await empSupabase
      .from("student_documents")
      .select("id, document_types(code)")
      .eq("student_id", student!.id);
    const passportDoc = docs?.find(
      (d) =>
        (d.document_types as unknown as { code: string } | null)?.code ===
        "passport",
    );
    expect(passportDoc).toBeTruthy();

    await empSupabase.from("document_files").insert({
      student_id: student!.id,
      student_document_id: passportDoc!.id,
      kind: "original",
      storage_path: `${student!.id}/${passportDoc!.id}/${crypto.randomUUID()}.pdf`,
      mime_type: "application/pdf",
      size: 512,
      uploaded_by: createdEmpId,
    });
    await empSupabase
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", passportDoc!.id);
    await empSupabase
      .from("student_documents")
      .update({ status: "validated" })
      .eq("id", passportDoc!.id);

    // 5. Admin inspects employee's History tab in en, fr, and ar (RTL + mobile viewport)
    await adminPage.goto(`/en/staff/${createdEmpId}?tab=history`);
    const docStatusCard = adminPage
      .locator("li", { hasText: `${empName} changed Passport of Seif Trabelsi:` })
      .filter({ hasText: "Validated" })
      .first();
    await expect(docStatusCard).toBeVisible();
    await expect(docStatusCard.getByText("Received")).toBeVisible();
    await expect(docStatusCard.getByText("Validated")).toBeVisible();
    await expect(adminPage.getByText("••••11").first()).toBeVisible();
    await expect(adminPage.getByText("••••99").first()).toBeVisible();

    const bodyText = await adminPage.locator("body").innerText();
    expect(bodyText).not.toContain("PASSPORT_E2E_1111");
    expect(bodyText).not.toContain("PASSPORT_E2E_9999");

    // Verify French history rendering
    await adminPage.goto(`/fr/staff/${createdEmpId}?tab=history`);
    await expect(
      adminPage
        .locator("li", { hasText: `${empName} a modifié Passeport de Seif Trabelsi` })
        .filter({ hasText: "Validé" })
        .first(),
    ).toBeVisible();

    // Verify Arabic RTL + 360px mobile overflow
    await adminPage.setViewportSize({ width: 360, height: 800 });
    await adminPage.goto(`/ar/staff/${createdEmpId}?tab=history`);
    await expect(adminPage.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(adminPage.getByText("جواز السفر").first()).toBeVisible();
    const overflow = await adminPage.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    // Reset viewport and return to English staff list to disable employee (with reassignment!)
    await adminPage.setViewportSize({ width: 1280, height: 800 });
    await adminPage.goto("/en/staff");
    await adminPage
      .getByRole("button", { name: `Disable ${empName}` })
      .first()
      .click();
    await expect(
      adminPage.getByText(/currently has 1 assigned student/i),
    ).toBeVisible();
    await adminPage.getByRole("combobox", { name: /Reassign students to/i }).click();
    await adminPage.getByRole("option", { name: "E2E Director" }).click();
    await adminPage
      .getByRole("button", { name: "Reassign and disable" })
      .click();
    await expect(
      adminPage.getByText("Disabled", { exact: true }).first(),
    ).toBeVisible();

    // Verify student was reassigned to Admin (E2E Director)
    const { data: reassigned } = await adminService
      .from("students")
      .select("assigned_to")
      .eq("id", student!.id)
      .single();
    expect(reassigned?.assigned_to).toBe(adminId);

    // 6. Disabled employee's next request logs them out and redirects to /en/login
    await empPage.reload();
    await empPage.waitForURL("**/en/login");

    await empContext.close();
    await adminContext.close();
  });
});
