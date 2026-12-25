import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../src/lib/supabase/database.types";
import { confirmTargetSupabase } from "./lib/confirm-target.mjs";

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

function parseArgs(argv: string[]): { email?: string; name?: string } {
  let email: string | undefined;
  let name: string | undefined;
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--email" && argv[i + 1]) {
      email = argv[++i];
    } else if (arg.startsWith("--email=")) {
      email = arg.slice("--email=".length);
    } else if (arg === "--name" && argv[i + 1]) {
      name = argv[++i];
    } else if (arg.startsWith("--name=")) {
      name = arg.slice("--name=".length);
    } else if (!arg.startsWith("--")) {
      positional.push(arg);
    }
  }

  return {
    email: email ?? positional[0],
    name: name ?? positional[1],
  };
}

function generateTemporaryPassword(): string {
  // Meets length >= 16 with mixed upper/lower/digits/symbols
  const raw = crypto.randomBytes(12).toString("base64url");
  return `Gts!${raw}9`;
}

const argsSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().min(2).max(120),
});

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    console.error(
      "Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local.",
    );
    process.exit(1);
  }

  const parsed = argsSchema.safeParse(parseArgs(process.argv.slice(2)));
  if (!parsed.success) {
    console.error(
      'Usage: node scripts/create-admin.ts --email "admin@example.com" --name "Director Name"',
    );
    process.exit(1);
  }

  const { email, name } = parsed.data;
  const confirmed = await confirmTargetSupabase({
    url,
    actionLabel: `Create admin profile for ${email}`,
    argv: process.argv.slice(2),
  });
  if (!confirmed) process.exit(1);

  const tempPassword = generateTemporaryPassword();

  const admin = createClient<Database>(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: userData, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
    });

  if (createError || !userData.user) {
    console.error(
      `Failed to create auth user: ${createError?.message ?? "unknown error"}`,
    );
    process.exit(1);
  }

  const userId = userData.user.id;
  const { error: profileError } = await admin.from("profiles").insert({
    id: userId,
    full_name: name,
    role: "admin",
    is_active: true,
    must_change_password: true,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    console.error(`Failed to create admin profile: ${profileError.message}`);
    process.exit(1);
  }

  console.log("Admin account created.");
  console.log(`Email: ${email}`);
  console.log(`Temporary password (shown once): ${tempPassword}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "Unexpected error");
  process.exit(1);
});
