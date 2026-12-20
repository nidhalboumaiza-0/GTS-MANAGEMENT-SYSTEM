import { execSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/supabase/database.types";

function loadEnvLocal() {
  const p = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    const v = m[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}

async function waitForServer(url: string, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not start at ${url}`);
}

async function main() {
  loadEnvLocal();
  const baseUrl = "http://127.0.0.1:3011";
  const sb = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const pubKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

  const runId = Date.now();
  const email = `e2e-qa-perf-${runId}@example.com`;
  const pw = `QaPerf!${crypto.randomBytes(6).toString("hex")}`;
  let adminId: string | null = null;
  let server: ReturnType<typeof spawn> | null = null;
  let seededPerf = false;

  try {
    console.log("Seeding 500 [demo:perf] students...");
    execSync("npx tsx scripts/fake-data.ts --count 500", { stdio: "inherit" });
    seededPerf = true;

    const { data: u, error: ue } = await sb.auth.admin.createUser({ email, password: pw, email_confirm: true });
    if (ue || !u.user) throw new Error(ue?.message ?? "createUser failed");
    adminId = u.user.id;
    await sb.from("profiles").insert({ id: adminId, full_name: "QA Perf Admin", role: "admin", is_active: true, must_change_password: false });

    const authed = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, pubKey, { auth: { persistSession: false, autoRefreshToken: false } });
    await authed.auth.signInWithPassword({ email, password: pw });

    console.log("\n=== DIRECT RPC TIMINGS (500+ students) ===");
    for (const [label, q] of [
      ["search_students (empty)", null],
      ["search_students (q='ben')", "ben"],
      ["search_students (q='سيف')", "سيف"],
      ["search_students (q='20123')", "20123"],
    ] as const) {
      const t0 = Date.now();
      const { error } = await authed.rpc("search_students", { p_query: q ?? undefined, p_limit: 50, p_offset: 0 });
      console.log(`  ${label}: ${Date.now() - t0} ms${error ? ` [ERROR: ${error.message}]` : ""}`);
    }

    server = spawn("npm", ["run", "start", "--", "-H", "127.0.0.1", "-p", "3011"], { shell: true, stdio: "ignore", env: { ...process.env } });
    await waitForServer(`${baseUrl}/fr/login`);

    const browser = await chromium.launch({ channel: "chrome" });
    try {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/fr/login`, { waitUntil: "domcontentloaded" });
      await page.getByLabel(/Adresse e-mail/i).fill(email);
      await page.getByLabel(/Mot de passe/i).fill(pw);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard", { timeout: 25_000 });

      console.log("\n=== PAGE LOAD TIMINGS WITH 500 EXTRA STUDENTS (target < 2000 ms) ===");
      for (const route of [
        "/fr/students",
        "/fr/students?q=ben",
        "/fr/dashboard",
        "/fr/statistics",
        "/fr/students/registrations",
      ]) {
        const t0 = Date.now();
        const res = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
        const ms = Date.now() - t0;
        console.log(`  ${route}: ${ms} ms (HTTP ${res?.status()}) ${ms < 2000 ? "OK" : "SLOW"}`);
      }

      // Command palette timing
      const tPal = Date.now();
      await page.keyboard.press("Control+k");
      await page.getByRole("dialog").waitFor({ state: "visible", timeout: 5000 });
      await page.getByRole("dialog").locator("input").fill("ben");
      await page.waitForTimeout(600);
      console.log(`  command palette ('ben'): ${Date.now() - tPal} ms (includes 200ms debounce)`);

      await ctx.close();
    } finally {
      await browser.close();
    }
  } finally {
    if (server) server.kill("SIGTERM");
    if (seededPerf) {
      console.log("\nCleaning 500 [demo:perf] students...");
      execSync("npx tsx scripts/fake-data.ts --clean-perf", { stdio: "inherit" });
    }
    if (adminId) {
      await sb.from("profiles").delete().eq("id", adminId);
      await sb.auth.admin.deleteUser(adminId);
    }
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
