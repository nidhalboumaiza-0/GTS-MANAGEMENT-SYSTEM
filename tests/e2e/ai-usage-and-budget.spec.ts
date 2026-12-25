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
  if (error || !data.user) {
    throw new Error(`Failed creating E2E user: ${error?.message}`);
  }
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

test.describe("Module 13B: Claude AI usage & monthly budget", () => {
  test("admin edits budget, inspects empty/populated AI usage & 100% pause/resume flow, and employee is denied", async ({
    browser,
  }) => {
    const runId = Date.now();
    const adminEmail = `e2e-ai13b-admin-${runId}@example.com`;
    const empEmail = `e2e-ai13b-emp-${runId}@example.com`;
    const password = `AiPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();

    const { data: origRow } = await adminService
      .from("app_settings")
      .select("value")
      .eq("key", "ai_monthly_budget_usd")
      .maybeSingle();
    const originalBudget = origRow?.value ?? 25;

    const adminId = await createUser({
      email: adminEmail,
      password,
      fullName: "AI Budget Admin E2E",
      role: "admin",
    });
    const empId = await createUser({
      email: empEmail,
      password,
      fullName: "AI Budget Emp E2E",
      role: "employee",
    });

    const createdUsageIds: string[] = [];
    const adminContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const empContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      // 1. Employee cannot open /fr/config/ai-usage
      const empPage = await empContext.newPage();
      await empPage.goto("/fr/login");
      await empPage.getByLabel(/Adresse e-mail/i).fill(empEmail);
      await empPage.getByLabel(/Mot de passe/i).fill(password);
      await empPage.getByRole("button", { name: /Se connecter/i }).click();
      await empPage.waitForURL("**/fr/dashboard");

      await empPage.goto("/fr/config/ai-usage");
      await expect(empPage.getByText(/Accès refusé/i).filter({ visible: true })).toBeVisible();

      // 2. Admin edits monthly budget in /fr/config/settings
      const adminPage = await adminContext.newPage();
      await adminPage.goto("/fr/login");
      await adminPage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await adminPage.getByLabel(/Mot de passe/i).fill(password);
      await adminPage.getByRole("button", { name: /Se connecter/i }).click();
      await adminPage.waitForURL("**/fr/dashboard");

      await adminPage.goto("/fr/config/settings");
      const budgetInput = adminPage.locator("#setting-ai-budget");
      await expect(budgetInput).toBeVisible();
      await budgetInput.fill("10");
      await adminPage.getByRole("button", { name: /Enregistrer/i }).click();
      await expect(adminPage.getByText("Paramètres enregistrés", { exact: true }).filter({ visible: true })).toBeVisible();

      // 3. Empty state on a month with no AI calls
      await adminPage.goto("/fr/config/ai-usage?month=2024-01");
      await expect(
        adminPage.getByRole("heading", { name: /Aucune utilisation de l'IA ce mois-ci/i }),
      ).toBeVisible();

      // 4. Seed fake Claude usage exceeding the $10 budget -> 100% pause across fr/en/ar
      const { data: u1 } = await adminService
        .from("ai_usage")
        .insert({
          user_id: empId,
          feature: "summary",
          model: "claude-sonnet-5-5",
          input_tokens: 4000,
          output_tokens: 1500,
          cached_tokens: 2000,
          cost_usd: 11.5,
          off_topic: true,
        })
        .select("id")
        .single();
      if (u1?.id) createdUsageIds.push(u1.id);

      await adminPage.goto("/fr/config/ai-usage");
      await expect(adminPage.getByText("IA en pause : budget mensuel atteint").filter({ visible: true }).first()).toBeVisible();
      await expect(adminPage.getByText("claude-sonnet-5-5").filter({ visible: true }).first()).toBeVisible();
      await expect(adminPage.getByText("AI Budget Emp E2E").filter({ visible: true }).first()).toBeVisible();

      await adminPage.goto("/en/config/ai-usage");
      await expect(adminPage.getByText("AI paused: monthly budget reached").filter({ visible: true }).first()).toBeVisible();

      await adminPage.goto("/ar/config/ai-usage");
      await expect(adminPage.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(adminPage.getByRole("alert").first()).toBeVisible();

      // 5. Resume from pause by raising budget above spend
      await adminPage.goto("/fr/config/ai-usage");
      await adminPage.getByRole("button", { name: /Reprendre/i }).first().click();
      await adminPage.locator("#resume-budget-input").fill("30");
      await adminPage.getByRole("button", { name: /Augmenter et reprendre/i }).click();
      await expect(adminPage.getByText("Budget augmenté : le service IA a repris.", { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(adminPage.getByText("IA en pause : budget mensuel atteint")).toHaveCount(0);

      const { data: resumedLog } = await adminService
        .from("activity_log")
        .select("action")
        .eq("actor_id", adminId)
        .eq("action", "ai_budget_resumed")
        .limit(1);
      expect(resumedLog?.length).toBeGreaterThan(0);
    } finally {
      await adminContext.close();
      await empContext.close();
      if (createdUsageIds.length > 0) {
        await adminService.from("ai_usage").delete().in("id", createdUsageIds);
      }
      await adminService
        .from("activity_log")
        .delete()
        .eq("actor_id", adminId)
        .in("action", ["ai_budget_resumed", "settings_updated"]);
      await adminService
        .from("app_settings")
        .upsert({ key: "ai_monthly_budget_usd", value: originalBudget });
      await adminService.from("profiles").delete().in("id", [adminId, empId]);
      await adminService.auth.admin.deleteUser(adminId);
      await adminService.auth.admin.deleteUser(empId);
    }
  });
});
