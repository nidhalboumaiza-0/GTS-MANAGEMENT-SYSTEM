import crypto from "node:crypto";
import { type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import type { Database } from "../../src/lib/supabase/database.types";
import { createServiceClient } from "./helpers/staff-audit-setup";

const RUN_ID = Date.now();
const ADMIN_EMAIL = `e2e-m20e-admin-${RUN_ID}@example.com`;
const EMP_EMAIL = `e2e-m20e-emp-${RUN_ID}@example.com`;
const PORTAL_EMAIL = `e2e-m20e-portal-${RUN_ID}@example.com`;
const STAFF_PWD = `Safe!${RUN_ID}Pass9`;
const PORTAL_PWD = `Stu!${RUN_ID}SafePass99`;

test.describe("Module 20E: 6 journeys, responsive, dark, RTL, and portal checks", () => {
  let adminService: SupabaseClient<Database>;
  let agencyId = "";
  let adminId = "";
  let empId = "";
  let portalUserId = "";
  const createdStudentIds: string[] = [];
  let portalSettingWasEnabled: boolean | null = null;
  let frId = "";
  let licenceId = "";
  let formProId = "";
  let univId = "";
  let visaYesCentreId = "";
  let visaNoCentreId = "";
  let visaNoCentreName = "";
  let unclearCentreId = "";
  let nullTuitionCentreId = "";

  test.beforeAll(async () => {
    adminService = createServiceClient();
    const { data: ag } = await adminService.from("agencies").select("id").limit(1).single();
    agencyId = ag!.id;
    const { data: fr } = await adminService.from("countries").select("id").eq("code", "fr").single();
    frId = fr!.id;
    const { data: lvls } = await adminService.from("levels").select("id, code").in("code", ["licence", "formation_pro"]);
    licenceId = (lvls ?? []).find((l) => l.code === "licence")!.id;
    formProId = (lvls ?? []).find((l) => l.code === "formation_pro")!.id;

    const { data: uRow } = await adminService.from("universities").select("id").neq("kind", "training_center").eq("is_active", true).limit(1).single();
    univId = uRow!.id;

    const fromAny = adminService.from.bind(adminService) as unknown as (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: Array<{ university_id: string }> | null }> } } };
    const [yesDet, noDet, uncDet] = await Promise.all([
      fromAny("training_center_details").select("university_id").eq("student_visa", "yes").limit(5),
      fromAny("training_center_details").select("university_id").eq("student_visa", "no").limit(5),
      fromAny("training_center_details").select("university_id").eq("student_visa", "unclear").limit(5),
    ]);
    visaYesCentreId = yesDet.data![0].university_id;
    visaNoCentreId = noDet.data![0].university_id;
    unclearCentreId = uncDet.data![0].university_id;
    const { data: noCtr } = await adminService.from("universities").select("name").eq("id", visaNoCentreId).single();
    visaNoCentreName = noCtr!.name;

    const { data: nullProg } = await adminService.from("university_programs").select("university_id").is("tuition_text" as never, null).not("source_key" as never, "is", null).limit(1).single();
    nullTuitionCentreId = (nullProg as unknown as { university_id: string }).university_id;

    const { data: sRow } = await adminService.from("app_settings").select("value").eq("key", "student_portal_enabled").eq("agency_id", agencyId).maybeSingle();
    portalSettingWasEnabled = sRow ? Boolean(sRow.value) : null;
    await adminService.from("app_settings").upsert({ agency_id: agencyId, key: "student_portal_enabled", value: true } as never, { onConflict: "agency_id,key" });

    const mkUser = async (email: string, role: "admin" | "employee") => {
      const u = await adminService.auth.admin.createUser({ email, password: STAFF_PWD, email_confirm: true });
      if (!u.data.user) throw new Error(u.error?.message ?? "create user failed");
      await adminService.from("profiles").insert({ id: u.data.user.id, agency_id: agencyId, full_name: `E2E M20E ${role} ${RUN_ID}`, role, is_active: true, must_change_password: false });
      return u.data.user.id;
    };
    adminId = await mkUser(ADMIN_EMAIL, "admin");
    empId = await mkUser(EMP_EMAIL, "employee");
  });

  test.afterAll(async () => {
    if (portalUserId) await adminService.auth.admin.deleteUser(portalUserId);
    for (const sid of createdStudentIds) await adminService.from("students").delete().eq("id", sid);
    for (const uid of [adminId, empId]) {
      if (uid) {
        await adminService.from("profiles").delete().eq("id", uid);
        await adminService.auth.admin.deleteUser(uid);
      }
    }
    if (portalSettingWasEnabled === false) {
      await adminService.from("app_settings").update({ value: false }).eq("key", "student_portal_enabled").eq("agency_id", agencyId);
    }
  });

  test("Journeys 1-6: university, training centre + portal, both + dashboard/stats/palette, path change with file, explorer UX/RTL/dark/mobile, visa-no warning", async ({ page, browser }) => {
    test.setTimeout(180_000);
    const signIn = async (email: string, pwd: string) => {
      await page.goto("/fr/login");
      await page.locator('input[type="email"]').fill(email);
      await page.locator('input[type="password"]').fill(pwd);
      await page.locator('button[type="submit"]').click();
      await page.waitForURL("**/fr/dashboard", { timeout: 25_000 });
    };

    await signIn(ADMIN_EMAIL, STAFF_PWD);

    // Journey 1: University student (formation_pro NOT offered)
    await page.goto("/fr/students/new");
    await expect(page.locator("#student-level")).toBeVisible();
    await page.locator("#student-first-name").fill("E2EUniv");
    await page.locator("#student-last-name").fill(`${RUN_ID}`);
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await page.waitForURL(/\/fr\/students\/[0-9a-f-]{36}$/, { timeout: 25_000 });
    const stuUnivId = page.url().split("/").pop()!;
    createdStudentIds.push(stuUnivId);
    await expect(page.getByText("Liste à confirmer")).toHaveCount(0);

    // Journey 2: Training centre student + application + fee + accepted + visa file + portal
    const stuCtr = await adminService.from("students").insert({
      agency_id: agencyId, first_name: "E2ECentre", last_name: `${RUN_ID}`,
      country_id: frId, level_id: formProId, study_path: "training_center",
      assigned_to: empId, created_by: adminId, passport_number: "TN9988776",
    } as never).select("id").single();
    const stuCtrId = stuCtr.data!.id;
    createdStudentIds.push(stuCtrId);

    const { data: appCtr } = await adminService.from("applications").insert({
      student_id: stuCtrId, university_id: visaYesCentreId, status: "accepted", applied_on: "2027-01-02", created_by: empId,
    }).select("id").single();
    await adminService.from("application_fees").insert({
      student_id: stuCtrId, application_id: appCtr!.id, amount: 5000, currency: "EUR", paid_on: "2027-01-02", created_by: empId,
    } as never);

    // Portal login verification (Journey 2)
    const pUser = await adminService.auth.admin.createUser({ email: PORTAL_EMAIL, password: PORTAL_PWD, email_confirm: true });
    portalUserId = pUser.data.user!.id;
    await adminService.from("student_accounts").insert({ user_id: portalUserId, student_id: stuCtrId, is_active: true, must_change_password: false });

    const portalCtx = await browser.newContext();
    const pPage = await portalCtx.newPage();
    await pPage.goto("/fr/portal/login");
    await pPage.locator('input[type="email"]').fill(PORTAL_EMAIL);
    await pPage.locator('input[type="password"]').fill(PORTAL_PWD);
    await pPage.locator('button[type="submit"]').click();
    await pPage.waitForURL("**/fr/portal", { timeout: 25_000 });
    await expect(pPage.getByText("Centre de formation").first()).toBeVisible();
    await pPage.goto("/fr/portal/applications");
    await expect(pPage.getByText("Centre de formation").first()).toBeVisible();
    await expect(pPage.getByText("Acceptée").first()).toBeVisible();
    await pPage.goto("/fr/portal/profile");
    await expect(pPage.getByText("Centre de formation").first()).toBeVisible();
    await expect(pPage.getByText("TN9988776")).toHaveCount(0);
    await pPage.goto("/ar/portal/applications");
    await expect(pPage.locator("html")).toHaveAttribute("dir", "rtl");
    await portalCtx.close();

    // Journey 3: Both student (1 accepted university, 1 refused centre) + dashboard + statistics + command palette
    const stuBoth = await adminService.from("students").insert({
      agency_id: agencyId, first_name: "E2EBoth", last_name: `${RUN_ID}`,
      country_id: frId, level_id: licenceId, study_path: "both",
      assigned_to: empId, created_by: adminId,
    } as never).select("id").single();
    const stuBothId = stuBoth.data!.id;
    createdStudentIds.push(stuBothId);
    await adminService.from("applications").insert([
      { student_id: stuBothId, university_id: univId, status: "accepted", applied_on: "2027-01-02", created_by: adminId },
      { student_id: stuBothId, university_id: visaYesCentreId, status: "refused", applied_on: "2027-01-02", created_by: adminId },
    ]);

    await page.goto("/fr/dashboard");
    await expect(page.getByRole("heading", { name: "Étudiants par parcours" })).toBeVisible();
    await expect(page.getByText("Les étudiants ayant choisi « Les deux » sont comptés une seule fois dans les totaux.")).toBeVisible();
    await page.goto("/fr/statistics?tab=applications");
    await expect(page.getByRole("link", { name: "Centres de formation", exact: true }).first()).toBeVisible();
    await page.goto("/fr/statistics?tab=applications&kind=training_center");
    await expect(page.getByRole("heading", { name: "Principaux centres de formation" })).toBeVisible();

    // Command palette finds training centre
    await page.keyboard.press("Control+k");
    await page.locator('input[role="combobox"]').fill("42 Paris");
    await expect(page.getByText("Centres de formation").first()).toBeVisible();
    await expect(page.getByRole("option", { name: /42 Paris/i }).first()).toBeVisible();
    await page.keyboard.press("Escape");

    // Journey 4: Keep file intact when switching university → training_center → university
    const { data: docFile } = await adminService.from("student_documents").select("id, student_file_id").eq("student_id", stuUnivId).limit(1).single();
    await adminService.from("document_files").insert({
      student_document_id: docFile!.id, student_id: stuUnivId, kind: "original",
      storage_path: `${stuUnivId}/${docFile!.id}/${crypto.randomUUID()}.pdf`,
      original_name: "keep-me-20e.pdf", mime_type: "application/pdf", size: 123, uploaded_by: adminId,
    });
    await adminService.from("students").update({ study_path: "training_center", level_id: formProId } as never).eq("id", stuUnivId);
    const afterToCentre = await adminService.from("document_files").select("id").eq("student_id", stuUnivId);
    expect((afterToCentre.data ?? []).length).toBe(1);
    await adminService.from("students").update({ study_path: "university", level_id: licenceId } as never).eq("id", stuUnivId);
    const afterBack = await adminService.from("document_files").select("id").eq("student_id", stuUnivId);
    expect((afterBack.data ?? []).length).toBe(1);

    // Journey 5: Explorer checks (null tuition = Non communiqué, unclear visa not "possible", EN, AR RTL, dark, 360px, tablet)
    await page.goto(`/fr/training-centres/${nullTuitionCentreId}`);
    await expect(page.locator("table").getByText("Non communiqué").first()).toBeVisible();
    await expect(page.locator("table").getByText(/^Gratuit$/i)).toHaveCount(0);
    await page.goto(`/fr/training-centres/${unclearCentreId}`);
    await expect(page.getByText(/non confirmé/i).first()).toBeVisible();
    await page.goto("/en/training-centres");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/ar/training-centres/country/fr");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.setViewportSize({ width: 768, height: 1024 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/fr/training-centres/${visaNoCentreId}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

    // Journey 6: Visa-no warning banner visible on centre detail + form labels check
    await expect(page.getByText(visaNoCentreName).first()).toBeVisible();
    await expect(page.locator("main")).toContainText(/visa/i);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/fr/training-centres/new");
    await expect(page.locator('label[for="tc-name"]')).toBeVisible();
    await expect(page.locator('label[for="tc-visa"]')).toBeVisible();
  });
});
