/**
 * Creates a Super Admin account locally (reads SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD from env
 * or prompts without printing secrets). Never commit credentials.
 *
 * Usage (PowerShell):
 *   $env:SUPER_ADMIN_EMAIL = Read-Host "Super Admin email"
 *   $env:SUPER_ADMIN_PASSWORD = Read-Host "Super Admin password (8+ chars)"
 *   npx tsx scripts/create-super-admin.ts
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal(): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(".env.local")) return out;
  for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
  return out;
}

async function main() {
  const env = { ...loadEnvLocal(), ...process.env };
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = env.SUPABASE_SECRET_KEY;
  const email = (env.SUPER_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = env.SUPER_ADMIN_PASSWORD ?? "";

  if (!url || !secretKey) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  if (!email.includes("@")) throw new Error("Set SUPER_ADMIN_EMAIL");
  if (password.length < 8) throw new Error("Set SUPER_ADMIN_PASSWORD (at least 8 characters)");

  const sb = createClient(url, secretKey);
  const res = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (res.error || !res.data.user) throw new Error(res.error?.message ?? "Failed creating auth user");

  const ins = await sb.from("super_admins").insert({ user_id: res.data.user.id, email });
  if (ins.error) {
    await sb.auth.admin.deleteUser(res.data.user.id);
    throw new Error(ins.error.message);
  }
  console.log(`Super Admin ready: ${email} (sign in at /fr/login -> redirects to /fr/super-admin)`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
