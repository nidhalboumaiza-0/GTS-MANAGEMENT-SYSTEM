import fs from "node:fs";
import path from "node:path";
import { type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import type { Database } from "../../src/lib/supabase/database.types";
import { createServiceClient } from "./helpers/staff-audit-setup";

const SHOTS_DIR = path.resolve(process.cwd(), "docs/reports/screenshots/student-space");

test.describe("Stage 8: Student space mobile-first multilingual UI, RTL & screenshots", () => {
  const runId = Date.now();
  let adminService: SupabaseClient<Database>;
  let studentId = "";
  let empId = "";
  let stuUserId = "";
  let origEnabled: unknown = false;
  const empEmail = `e2e-s8-emp-${runId}@example.com`;
  const stuEmail = `e2e-s8-stu-${runId}@example.com`;
  const tempPassword = `Temp!${runId}Safe9`;
  const newPassword = `NewStu!${runId}Safe99`;

  test.beforeAll(async () => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    adminService = createServiceClient();
    const GTS_AGENCY_ID = "00000000-0000-4000-8000-000000000001";
    const prev = await adminService.from("app_settings").select("value").eq("agency_id", GTS_AGENCY_ID).eq("key", "student_portal_enabled").maybeSingle();
    origEnabled = prev.data?.value ?? false;
    await adminService.from("app_settings").upsert({ agency_id: GTS_AGENCY_ID, key: "student_portal_enabled", value: true }, { onConflict: "agency_id,key" });

    const { data: fr } = await adminService.from("countries").select("id").eq("code", "fr").single();
    const { data: lic } = await adminService.from("levels").select("id").eq("code", "licence").single();
    const { data: univ } = await adminService.from("universities").select("id").limit(1).single();
    if (!fr || !lic || !univ) throw new Error("Missing seeded fr/licence/univ");

    const emp = await adminService.auth.admin.createUser({ email: empEmail, password: `Emp!${runId}Pass`, email_confirm: true });
    if (emp.error || !emp.data.user) throw new Error(emp.error?.message ?? "emp create failed");
    empId = emp.data.user.id;
    await adminService.from("profiles").insert({ id: empId, full_name: "S8 Advisor", role: "employee", is_active: true, must_change_password: false });

    const stu = await adminService
      .from("students")
      .insert({
        first_name: "Yasmine",
        last_name: `S8_${runId}`,
        name_ar: "ياسمين",
        email: stuEmail,
        passport_number: "TN9876543",
        country_id: fr.id,
        level_id: lic.id,
        assigned_to: empId,
        created_by: empId,
      })
      .select("id")
      .single();
    if (stu.error || !stu.data) throw new Error(stu.error?.message ?? "student create failed");
    studentId = stu.data.id;

    // Add realistic application + fee + payment so mobile screenshots show real populated states
    const appRes = await adminService
      .from("applications")
      .insert({
        student_id: studentId,
        university_id: univ.id,
        applied_on: "2026-12-15",
        is_free: false,
        expected_fee_amount: 8500,
        expected_fee_currency: "EUR",
        status: "submitted",
        created_by: empId,
      })
      .select("id")
      .single();
    if (appRes.data) {
      await adminService.from("application_fees").insert({
        application_id: appRes.data.id,
        student_id: studentId,
        amount: 8500,
        currency: "EUR",
        paid_on: "2026-12-16",
        recorded_by: empId,
      });
    }
    await adminService.from("student_payments").insert({
      student_id: studentId,
      amount: 5000,
      currency: "EUR",
      received_on: "2026-12-18",
      note: "INTERNAL SECRET NOTE — must never leak",
      recorded_by: empId,
    });

    const u = await adminService.auth.admin.createUser({ email: stuEmail, password: tempPassword, email_confirm: true });
    if (u.error || !u.data.user) throw new Error(u.error?.message ?? "student auth failed");
    stuUserId = u.data.user.id;
    const acc = await adminService.from("student_accounts").insert({
      user_id: stuUserId,
      student_id: studentId,
      is_active: true,
      must_change_password: true,
      created_by: empId,
    });
    if (acc.error) throw acc.error;
  });

  test.afterAll(async () => {
    const GTS_AGENCY_ID = "00000000-0000-4000-8000-000000000001";
    await adminService.from("app_settings").upsert({ agency_id: GTS_AGENCY_ID, key: "student_portal_enabled", value: origEnabled as never }, { onConflict: "agency_id,key" });
    if (stuUserId) await adminService.auth.admin.deleteUser(stuUserId);
    if (studentId) await adminService.from("students").delete().eq("id", studentId);
    if (empId) await adminService.auth.admin.deleteUser(empId);
  });

  test("first login, forced password change, all 6 pages, FR/EN/AR RTL, 360/768/1440px & screenshots", async ({ page }) => {
    // 1. Wrong password gives uniform message (capture both desktop AuthShell & mobile 360px)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/fr/portal/login");
    await page.screenshot({ path: path.join(SHOTS_DIR, "login-fr-1440.png"), fullPage: true });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByLabel("Adresse e-mail").fill(stuEmail);
    await page.getByLabel("Mot de passe").fill("WrongPassword123!");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText("Identifiants invalides ou accès indisponible.")).toBeVisible();
    await page.screenshot({ path: path.join(SHOTS_DIR, "login-fr-360.png"), fullPage: true });

    // 2. First login forces password change
    await page.getByLabel("Mot de passe").fill(tempPassword);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await page.waitForURL("**/fr/portal/account?first=1");
    await expect(page.getByText("Première connexion :")).toBeVisible();
    await page.getByLabel("Nouveau mot de passe").fill(newPassword);
    await page.getByLabel("Confirmer le mot de passe").fill(newPassword);
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await page.waitForURL("**/fr/portal");

    // 3. Visit all 7 pages across phone 360px/390px, FR/EN/AR and verify zero overflow + masked passport + zero leaked internal notes
    const routes = [
      { path: "/portal", shot: "home" },
      { path: "/portal/documents", shot: "documents" },
      { path: "/portal/applications", shot: "applications" },
      { path: "/portal/visa", shot: "visa" },
      { path: "/portal/payments", shot: "payments" },
      { path: "/portal/profile", shot: "profile" },
      { path: "/portal/account", shot: "account" },
    ];

    for (const r of routes) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/fr${r.path}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2), `fr 390 ${r.path}`).toBe(false);
      await page.screenshot({ path: path.join(SHOTS_DIR, `${r.shot}-fr-390.png`), fullPage: true });

      await page.setViewportSize({ width: 360, height: 740 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2), `fr 360 ${r.path}`).toBe(false);
      await page.screenshot({ path: path.join(SHOTS_DIR, `${r.shot}-fr-360.png`), fullPage: true });

      if (r.shot === "profile") {
        await expect(page.getByText("••••••543")).toBeVisible();
        expect(await page.locator("body").textContent()).not.toContain("TN9876543");
      }
      if (r.shot === "payments") {
        await expect(page.getByText("85.00 EUR").first()).toBeVisible();
        await expect(page.getByText("35.00 EUR").first()).toBeVisible();
        expect(await page.locator("body").textContent()).not.toContain("INTERNAL SECRET NOTE");
      }
    }

    // Desktop 1440 + tablet 768 + EN & AR (RTL)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/fr/portal");
    await page.screenshot({ path: path.join(SHOTS_DIR, "home-fr-1440.png"), fullPage: true });

    await page.goto("/en/portal");
    await page.screenshot({ path: path.join(SHOTS_DIR, "home-en-1440.png"), fullPage: true });

    await page.goto("/ar/portal");
    expect(await page.evaluate(() => document.documentElement.dir)).toBe("rtl");
    await page.screenshot({ path: path.join(SHOTS_DIR, "home-ar-1440.png"), fullPage: true });

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/ar/portal");
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);
    await page.screenshot({ path: path.join(SHOTS_DIR, "home-ar-360.png"), fullPage: true });

    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto("/fr/portal/documents");
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)).toBe(false);
  });
});
