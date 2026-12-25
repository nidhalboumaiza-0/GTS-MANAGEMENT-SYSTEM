import { execFileSync } from "node:child_process";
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
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

test.describe("First-login password change for script-created admin", () => {
  const runId = Date.now();
  const adminEmail = `script-admin-${runId}@example.com`;
  const adminName = `Script Admin ${runId}`;
  const newPassword = `ScriptNew!${runId}Pass`;
  let tempPassword = "";
  let createdAdminId = "";
  let adminService: SupabaseClient<Database>;

  test.beforeAll(() => {
    adminService = createClient<Database>(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const out = execFileSync(
      "node",
      [
        "scripts/create-admin.ts",
        "--email",
        adminEmail,
        "--name",
        adminName,
        "--yes",
      ],
      { encoding: "utf8" },
    );
    const match = /Temporary password \(shown once\):\s*(\S+)/.exec(out);
    if (!match) {
      throw new Error("create-admin.ts did not print a temporary password");
    }
    tempPassword = match[1];
  });

  test.afterAll(async () => {
    if (!createdAdminId) {
      const { data } = await adminService.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      createdAdminId =
        data?.users.find((u) => u.email === adminEmail)?.id ?? "";
    }
    if (createdAdminId) {
      await adminService.auth.admin.deleteUser(createdAdminId);
    }
  });

  test("first login forces password change, shows rules and specific errors, lands on home, and logs password_changed", async ({
    page,
  }) => {
    await page.goto("/fr/login");
    await page.getByLabel("Adresse e-mail").fill(adminEmail);
    await page.getByLabel("Mot de passe").fill(tempPassword);
    await page.getByRole("button", { name: "Se connecter" }).click();

    await page.waitForURL("**/fr/change-password");

    // Password rules are visible before typing
    await expect(page.getByText("Règles du mot de passe").filter({ visible: true })).toBeVisible();
    await expect(page.getByText("De 8 à 128 caractères.").filter({ visible: true })).toBeVisible();

    // Submitting the same temporary password displays the specific error
    await page.getByLabel("Nouveau mot de passe").fill(tempPassword);
    await page.getByLabel("Confirmer le mot de passe").fill(tempPassword);
    await page
      .getByRole("button", { name: "Enregistrer le mot de passe" })
      .click();
    await expect(
      page.getByText(
        "Le nouveau mot de passe doit être différent de votre mot de passe actuel.",
      ).filter({ visible: true }),
    ).toBeVisible();

    // Submitting a valid new password lands on the home page
    await page.getByLabel("Nouveau mot de passe").fill(newPassword);
    await page.getByLabel("Confirmer le mot de passe").fill(newPassword);
    await page
      .getByRole("button", { name: "Enregistrer le mot de passe" })
      .click();
    await page.waitForURL("**/fr/dashboard");

    // Resolve created admin ID and check History shows password_changed
    const { data } = await adminService.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    createdAdminId =
      data?.users.find((u) => u.email === adminEmail)?.id ?? "";
    expect(createdAdminId).not.toBe("");

    await page.goto(`/fr/staff/${createdAdminId}?tab=history`);
    await expect(
      page
        .getByRole("tabpanel", { name: "Historique" })
        .locator("p:visible", { hasText: `${adminName} a modifié son mot de passe` })
        .first(),
    ).toBeVisible();
  });
});
