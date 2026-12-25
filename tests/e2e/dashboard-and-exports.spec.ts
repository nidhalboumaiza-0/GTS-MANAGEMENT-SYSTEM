import crypto from "node:crypto";
import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

async function createStaffUser(opts: {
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
  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: opts.fullName,
    role: opts.role,
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(profErr.message);
  }
  return data.user.id;
}

test.describe("Module 10: admin/employee dashboard, count parity, and CSV exports", () => {
  test("dashboard counts match filtered student list, employee sees scoped view and gets 403 on export, CSV preserves Arabic & masks passport", async ({
    browser,
  }) => {
    const runId = Date.now();
    const adminEmail = `e2e-m10-adm-${runId}@example.com`;
    const empEmail = `e2e-m10-emp-${runId}@example.com`;
    const password = `M10Pass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    const createdStudentIds: string[] = [];

    const [adminId, empId, swissRes, masterRes] = await Promise.all([
      createStaffUser({ email: adminEmail, password, fullName: `Admin M10 ${runId}`, role: "admin" }),
      createStaffUser({ email: empEmail, password, fullName: `Emp M10 ${runId}`, role: "employee" }),
      adminService.from("countries").select("id").eq("code", "ch").single(),
      adminService.from("levels").select("id").eq("code", "master").single(),
    ]);

    const rawPassport = `TN89${String(runId).slice(-4)}`;
    const { data: student } = await adminService
      .from("students")
      .insert({
        first_name: "Amine",
        last_name: `Mod10${runId}`,
        name_ar: "أمين التونسي",
        phone: "+216 20 112 233",
        passport_number: rawPassport,
        country_id: swissRes.data!.id,
        level_id: masterRes.data!.id,
        created_by: empId,
        assigned_to: empId,
      })
      .select("id")
      .single();
    createdStudentIds.push(student!.id);

    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const empCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      // 1. Admin checks dashboard -> verifies open count matches /students?status=open
      const adminPage = await adminCtx.newPage();
      await adminPage.goto("/fr/login");
      await adminPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await adminPage.getByLabel(/Mot de passe/i).fill(password);
      await adminPage.getByRole("button", { name: /Se connecter/i }).click();
      await adminPage.waitForURL("**/fr/dashboard");

      await adminPage.getByRole("link", { name: "Tableau de bord", exact: true }).first().click();
      await adminPage.waitForURL("**/fr/dashboard");

      // Verify 5-month registrations chart and click current month bar -> Registrations -> student row -> Back
      const regChart = adminPage.locator("figure", { hasText: "Inscriptions par mois" });
      const monthLinks = regChart.locator('a[href*="/students/registrations?year="]');
      await expect(monthLinks).toHaveCount(5);
      const currentMonthHref = await monthLinks.last().getAttribute("href");
      expect(currentMonthHref).toBeTruthy();
      await monthLinks.last().click();
      await adminPage.waitForURL(`**${currentMonthHref}`);
      const studentCell = adminPage.locator("tbody tr", { hasText: `Amine Mod10${runId}` }).first();
      await expect(studentCell).toBeVisible();
      await studentCell.locator("td").nth(5).click();
      await adminPage.waitForURL(`**/fr/students/${student!.id}`);
      await adminPage.getByRole("button", { name: /Retour aux étudiants/i }).click();
      await adminPage.waitForURL(`**${currentMonthHref}`);

      await adminPage.getByRole("link", { name: "Tableau de bord", exact: true }).first().click();
      await adminPage.waitForURL("**/fr/dashboard");

      const openCard = adminPage.locator('a[href*="/students?status=open"]').first();
      await expect(openCard).toBeVisible();
      let openText = "0";
      await expect.poll(async () => {
        const a = (await openCard.locator("p.text-2xl").textContent()) ?? "0";
        await adminPage.waitForTimeout(150);
        const b = (await openCard.locator("p.text-2xl").textContent()) ?? "0";
        openText = b;
        return a === b && Number.parseInt(b.replace(/\D/g, ""), 10) >= 1;
      }).toBe(true);
      const dashboardOpenCount = Number.parseInt(openText.replace(/\D/g, ""), 10);
      expect(dashboardOpenCount).toBeGreaterThanOrEqual(1);

      await openCard.click();
      await adminPage.waitForURL("**/fr/students?status=open");
      await expect(adminPage.getByText(`${dashboardOpenCount} étudiant(s)`, { exact: true }).filter({ visible: true })).toBeVisible();

      // 2. Admin downloads filtered students CSV with Arabic preserved and passport masked
      const [download] = await Promise.all([
        adminPage.waitForEvent("download"),
        adminPage.getByRole("link", { name: /Exporter CSV/i }).click(),
      ]);
      const csvPath = await download.path();
      const csvContent = fs.readFileSync(csvPath!, "utf8");
      expect(csvContent.startsWith("\uFEFF")).toBe(true);
      expect(csvContent).toContain("أمين التونسي");
      expect(csvContent).toContain(`••••${rawPassport.slice(-2)}`);
      expect(csvContent).not.toContain(rawPassport);

      // 3. Admin views /fr/activity and sees export logged + downloads activity CSV
      await adminPage.goto("/fr/activity");
      await expect(adminPage.getByRole("heading", { name: "Journal d'activité" })).toBeVisible();
      await expect(adminPage.getByText("Export", { exact: false }).filter({ visible: true }).first()).toBeVisible();

      const [actDownload] = await Promise.all([
        adminPage.waitForEvent("download"),
        adminPage.getByRole("link", { name: /Exporter CSV/i }).click(),
      ]);
      const actCsv = fs.readFileSync((await actDownload.path())!, "utf8");
      expect(actCsv.startsWith("\uFEFF")).toBe(true);

      // 4. Employee sees light dashboard and gets 403 on export endpoint
      const empPage = await empCtx.newPage();
      await empPage.goto("/fr/login");
      await empPage.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await empPage.getByLabel(/Mot de passe/i).fill(password);
      await empPage.getByRole("button", { name: /Se connecter/i }).click();
      await empPage.waitForURL("**/fr/dashboard");

      await empPage.getByRole("link", { name: "Tableau de bord", exact: true }).first().click();
      await empPage.waitForURL("**/fr/dashboard");
      await expect(empPage.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
      await expect(empPage.locator("#main-content").getByRole("link", { name: /Mes statistiques/i })).toBeVisible();
      await expect(empPage.locator("#main-content").getByRole("link", { name: /Documents manquants/i })).toBeVisible();
      await expect(empPage.getByRole("link", { name: /Exporter les étudiants/i })).toHaveCount(0);

      const empExportStatus = await empPage.evaluate(async () => {
        const res = await fetch("/api/exports/students?locale=fr");
        return res.status;
      });
      expect(empExportStatus).toBe(403);
    } finally {
      await adminCtx.close();
      await empCtx.close();
      if (createdStudentIds.length) await adminService.from("students").delete().in("id", createdStudentIds);
      await adminService.from("profiles").delete().in("id", [adminId, empId]);
      await adminService.auth.admin.deleteUser(adminId);
      await adminService.auth.admin.deleteUser(empId);
    }
  });
});
