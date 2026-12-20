import { spawn } from "node:child_process";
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
  throw new Error(`Server did not become ready at ${url}`);
}

const ROUTES = [
  { name: "dashboard", path: "/dashboard" },
  { name: "students", path: "/students" },
  { name: "registrations", path: "/students/registrations" },
  { name: "statistics", path: "/statistics" },
  { name: "universities", path: "/universities" },
  { name: "catalog-updates", path: "/catalog/updates" },
  { name: "emails-to-check", path: "/emails/to-check" },
  { name: "emails", path: "/emails" },
  { name: "staff", path: "/staff" },
  { name: "activity", path: "/activity" },
  { name: "config", path: "/config" },
  { name: "config-settings", path: "/config/settings" },
  { name: "config-inbox", path: "/config/inbox" },
  { name: "config-ai-usage", path: "/config/ai-usage" },
];

const RAW_KEY_RE = /\b(students|dashboard|emails|universities|config|common|staff|activity|statistics|auth|shell|visa|scholarships)\.[a-z][a-zA-Z0-9_]{2,}\b/;

interface AuditIssue {
  route: string;
  locale: string;
  theme: string;
  viewport: string;
  kind: string;
  detail: string;
  screenshot?: string;
}

async function main() {
  loadEnvLocal();
  const baseUrl = "http://127.0.0.1:3010";
  const outDir = path.resolve(process.cwd(), "docs/reports/qa-screenshots");
  fs.mkdirSync(outDir, { recursive: true });

  const server = spawn("npm", ["run", "start", "--", "-H", "127.0.0.1", "-p", "3010"], {
    shell: true,
    stdio: "ignore",
    env: { ...process.env },
  });

  const sb = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const runId = Date.now();
  const email = `e2e-qa-vis-${runId}@example.com`;
  const pw = `QaVis!${crypto.randomBytes(6).toString("hex")}`;
  let adminId: string | null = null;
  const issues: AuditIssue[] = [];
  const timings: Array<{ label: string; ms: number }> = [];

  try {
    await waitForServer(`${baseUrl}/fr/login`);

    // API auth boundary checks
    console.log("=== API AUTH CHECKS ===");
    for (const [label, url, headers] of [
      ["/api/jobs/sync (no token)", `${baseUrl}/api/jobs/sync`, {}],
      ["/api/jobs/sync (wrong token)", `${baseUrl}/api/jobs/sync`, { authorization: "Bearer wrong-secret" }],
      ["/api/jobs/reminders (no token)", `${baseUrl}/api/jobs/reminders`, {}],
      ["/api/jobs/reminders (wrong token)", `${baseUrl}/api/jobs/reminders`, { authorization: "Bearer wrong-secret" }],
      ["/api/emails/fake/attachments/1 (logged out)", `${baseUrl}/api/emails/00000000-0000-4000-8000-000000000001/attachments/1`, {}],
    ] as const) {
      const r = await fetch(url, { headers: headers as Record<string, string> });
      console.log(`  ${label}: HTTP ${r.status}`);
      if (r.status !== 401) issues.push({ route: label, locale: "-", theme: "-", viewport: "-", kind: "security", detail: `Expected 401, got ${r.status}` });
    }

    const { data: u, error: ue } = await sb.auth.admin.createUser({ email, password: pw, email_confirm: true });
    if (ue || !u.user) throw new Error(ue?.message ?? "createUser failed");
    adminId = u.user.id;
    await sb.from("profiles").insert({ id: adminId, full_name: "QA Visual Admin", role: "admin", is_active: true, must_change_password: false });

    const browser = await chromium.launch({ channel: "chrome" });
    try {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();

      // Login screenshot + 404 check
      await page.goto(`${baseUrl}/fr/login`, { waitUntil: "domcontentloaded" });
      await page.screenshot({ path: path.join(outDir, "login-fr-light-desktop.png") });
      await page.getByLabel(/Adresse e-mail/i).fill(email);
      await page.getByLabel(/Mot de passe/i).fill(pw);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard", { timeout: 25_000 });

      // 404 check
      const r404 = await page.goto(`${baseUrl}/fr/this-page-does-not-exist-qa`, { waitUntil: "domcontentloaded" });
      console.log(`  404 route status: HTTP ${r404?.status()}`);
      await page.screenshot({ path: path.join(outDir, "404-fr-light-desktop.png") });

      // Full route sweep: fr/en/ar x light/dark x desktop (1440) + mobile (390) spot/full
      for (const locale of ["fr", "en", "ar"] as const) {
        const expectedDir = locale === "ar" ? "rtl" : "ltr";
        for (const theme of ["light", "dark"] as const) {
          await ctx.addCookies([{ name: "NEXT_THEME", value: theme, url: baseUrl }]);
          await ctx.addCookies([{ name: "NEXT_LOCALE", value: locale, url: baseUrl }]);
          await page.setViewportSize({ width: 1440, height: 900 });

          for (const route of ROUTES) {
            const t0 = Date.now();
            const res = await page.goto(`${baseUrl}/${locale}${route.path}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
            await page.waitForTimeout(300);
            const ms = Date.now() - t0;
            if (locale === "fr" && theme === "light") timings.push({ label: route.path, ms });

            const shotName = `${route.name}-${locale}-${theme}-desktop.png`;
            const shouldShot =
              (locale === "fr" && theme === "light") ||
              (locale === "fr" && theme === "dark" && ["dashboard", "students", "statistics", "emails-to-check", "catalog-updates"].includes(route.name)) ||
              (locale === "ar" && ["dashboard", "students", "universities", "catalog-updates", "emails-to-check"].includes(route.name)) ||
              (locale === "en" && theme === "light" && ["dashboard", "students", "config-settings"].includes(route.name));
            if (shouldShot) await page.screenshot({ path: path.join(outDir, shotName) });

            const check = await page.evaluate((reSrc) => {
              const dir = document.documentElement.getAttribute("dir");
              const text = (document.querySelector("#main-content") ?? document.body).textContent ?? "";
              const rawKeyMatch = new RegExp(reSrc).exec(text);
              const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
              const inputs = Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='checkbox']):not([type='file']):not([type='radio'])"));
              const missingPlaceholder = inputs.filter((el) => {
                const style = getComputedStyle(el);
                if (style.display === "none" || style.visibility === "hidden") return false;
                return !(el.getAttribute("placeholder") ?? "").trim();
              }).map((el) => el.getAttribute("id") || el.getAttribute("name") || el.getAttribute("type"));
              return { dir, rawKey: rawKeyMatch?.[0] ?? null, overflow, missingPlaceholder };
            }, RAW_KEY_RE.source);

            if ((res?.status() ?? 0) >= 400) issues.push({ route: route.path, locale, theme, viewport: "desktop", kind: "http", detail: `HTTP ${res?.status()}` });
            if (check.dir !== expectedDir) issues.push({ route: route.path, locale, theme, viewport: "desktop", kind: "rtl", detail: `Expected dir=${expectedDir}, got ${check.dir}` });
            if (check.rawKey) issues.push({ route: route.path, locale, theme, viewport: "desktop", kind: "i18n", detail: `Possible raw key: ${check.rawKey}` });
            if (check.overflow) issues.push({ route: route.path, locale, theme, viewport: "desktop", kind: "layout", detail: "Horizontal overflow on 1440px" });
            if (check.missingPlaceholder.length > 0 && theme === "light") {
              issues.push({ route: route.path, locale, theme, viewport: "desktop", kind: "placeholder", detail: `Missing placeholder: ${check.missingPlaceholder.join(", ")}` });
            }
          }
        }

        // Mobile 390px pass (light theme)
        await ctx.addCookies([{ name: "NEXT_THEME", value: "light", url: baseUrl }]);
        await page.setViewportSize({ width: 390, height: 844 });
        for (const route of ROUTES.filter((r) => ["dashboard", "students", "universities", "catalog-updates", "emails-to-check", "config-settings"].includes(r.name))) {
          await page.goto(`${baseUrl}/${locale}${route.path}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
          await page.waitForTimeout(250);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
          const shotName = `${route.name}-${locale}-light-mobile.png`;
          if (locale === "fr" || (locale === "ar" && ["dashboard", "students"].includes(route.name))) {
            await page.screenshot({ path: path.join(outDir, shotName) });
          }
          if (overflow) issues.push({ route: route.path, locale, theme: "light", viewport: "390px", kind: "mobile_overflow", detail: "Horizontal scroll on 390px", screenshot: shotName });
        }
      }

      await ctx.close();
    } finally {
      await browser.close();
    }

    fs.writeFileSync(path.join(outDir, "audit-results.json"), JSON.stringify({ issues, timings }, null, 2));
    console.log(`\n=== VISUAL & I18N AUDIT DONE ===`);
    console.log(`Issues found: ${issues.length}`);
    for (const iss of issues) console.log(`  [${iss.kind}] ${iss.locale}/${iss.theme}/${iss.viewport} ${iss.route}: ${iss.detail}`);
    console.log(`\n=== ROUTE LOAD TIMINGS (fr/light/1440px, baseline ~40 demo students) ===`);
    for (const t of timings) console.log(`  ${t.label}: ${t.ms} ms`);
  } finally {
    server.kill("SIGTERM");
    if (adminId) {
      await sb.from("profiles").delete().eq("id", adminId);
      await sb.auth.admin.deleteUser(adminId);
    }
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
