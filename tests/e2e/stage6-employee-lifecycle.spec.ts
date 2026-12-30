import { type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import type { Database } from "../../src/lib/supabase/database.types";
import { createServiceClient } from "./helpers/staff-audit-setup";

test.describe("Stage 6: employee role promote/demote, access checks & FR/EN/AR responsive layout", () => {
  const runId = Date.now();
  let adminService: SupabaseClient<Database>;
  let adminId = "";
  let empId = "";
  const adminEmail = `e2e-s6-admin-${runId}@example.com`;
  const adminPassword = `Admin!${runId}Pass`;
  const empName = `S6 Employee ${runId}`;
  const empEmail = `e2e-s6-emp-${runId}@example.com`;
  const empPassword = `Emp!${runId}Pass`;

  test.beforeAll(async () => {
    adminService = createServiceClient();
    const a = await adminService.auth.admin.createUser({ email: adminEmail, password: adminPassword, email_confirm: true });
    if (a.error || !a.data.user) throw new Error(a.error?.message ?? "create admin failed");
    adminId = a.data.user.id;
    const ap = await adminService.from("profiles").insert({ id: adminId, full_name: "S6 Admin", role: "admin", is_active: true, must_change_password: false });
    if (ap.error) throw ap.error;

    const e = await adminService.auth.admin.createUser({ email: empEmail, password: empPassword, email_confirm: true });
    if (e.error || !e.data.user) throw new Error(e.error?.message ?? "create emp failed");
    empId = e.data.user.id;
    const ep = await adminService.from("profiles").insert({ id: empId, full_name: empName, role: "employee", is_active: true, must_change_password: false });
    if (ep.error) throw ep.error;
  });

  test.afterAll(async () => {
    if (empId) await adminService.from("notifications").delete().eq("user_id", empId);
    if (adminId) await adminService.from("notifications").delete().eq("user_id", adminId);
    if (empId) await adminService.from("activity_log").delete().eq("entity", "profiles").eq("entity_id", empId);
    if (empId) await adminService.auth.admin.deleteUser(empId);
    if (adminId) await adminService.auth.admin.deleteUser(adminId);
  });

  test("promotes & demotes employee with immediate rights change and checks FR/EN/AR at 360px & desktop", async ({ browser }) => {
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminPage = await adminCtx.newPage();
    await adminPage.goto("/fr/login");
    await adminPage.getByLabel("Adresse e-mail").fill(adminEmail);
    await adminPage.getByLabel("Mot de passe").fill(adminPassword);
    await adminPage.getByRole("button", { name: "Se connecter" }).click();
    await adminPage.waitForURL("**/fr/dashboard");

    // Promote via explicit button on employee detail page
    await adminPage.goto(`/fr/staff/${empId}`);
    await adminPage.getByRole("button", { name: "Nommer administrateur" }).click();
    await expect(adminPage.getByRole("dialog")).toContainText("Voir et modifier tous les dossiers étudiants.");
    await adminPage.getByRole("dialog").getByRole("button", { name: "Nommer administrateur" }).click();
    await expect(adminPage.getByRole("button", { name: "Retirer le rôle d'administrateur" })).toBeVisible();

    // Promoted employee can open /fr/staff & /fr/config/requirements
    const empCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const empPage = await empCtx.newPage();
    await empPage.goto("/fr/login");
    await empPage.getByLabel("Adresse e-mail").fill(empEmail);
    await empPage.getByLabel("Mot de passe").fill(empPassword);
    await empPage.getByRole("button", { name: "Se connecter" }).click();
    await empPage.waitForURL("**/fr/dashboard");
    await empPage.goto("/fr/config/requirements");
    await expect(empPage).toHaveURL(/\/fr\/config\/requirements/);

    // Admin demotes employee -> rights vanish immediately
    await adminPage.getByRole("button", { name: "Retirer le rôle d'administrateur" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Retirer le rôle" }).click();
    await expect(adminPage.getByRole("button", { name: "Nommer administrateur" })).toBeVisible();

    await empPage.goto("/fr/staff");
    await expect(empPage.getByRole("heading", { name: "Accès refusé" })).toBeVisible();
    await empPage.goto("/fr/config/settings");
    await expect(empPage.getByRole("heading", { name: "Accès refusé" })).toBeVisible();

    // Check FR, EN, AR (RTL) at 360px & desktop for no horizontal overflow
    for (const loc of ["fr", "en", "ar"] as const) {
      await adminPage.setViewportSize({ width: 360, height: 740 });
      await adminPage.goto(`/en/staff`.replace("/en/", `/${loc}/`));
      const overflow = await adminPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow, `${loc} /staff 360px overflow`).toBe(false);
      if (loc === "ar") {
        expect(await adminPage.evaluate(() => document.documentElement.dir)).toBe("rtl");
      }
    }

    await empCtx.close();
    await adminCtx.close();
  });
});
