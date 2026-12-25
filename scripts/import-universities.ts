import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";
import { confirmTargetSupabase } from "./lib/confirm-target.mjs";

const require = createRequire(import.meta.url);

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

function parseCliArgs(argv: string[]): { filePath: string; dryRun: boolean } {
  let filePath = "supabase/data/universities_tunisian_students.json";
  let dryRun = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--file" && argv[i + 1]) {
      filePath = argv[++i];
    } else if (arg.startsWith("--file=")) {
      filePath = arg.slice("--file=".length);
    }
  }
  return { filePath, dryRun };
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local.");
    process.exit(1);
  }

  const { filePath, dryRun } = parseCliArgs(process.argv.slice(2));
  if (!dryRun) {
    const confirmed = await confirmTargetSupabase({
      url,
      actionLabel: `Import universities from ${path.basename(filePath)}`,
      argv: process.argv.slice(2),
    });
    if (!confirmed) process.exit(1);
  }
  const resolvedPath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`File not found: ${resolvedPath}`);
    process.exit(1);
  }

  const rawJson = JSON.parse(fs.readFileSync(resolvedPath, "utf8")) as unknown;
  const { runUniversityImport } = require("../src/features/universities/importer.ts") as typeof import("../src/features/universities/importer");

  const supabase = createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const summary = await runUniversityImport({
    supabase,
    rawJson,
    sourceName: path.basename(resolvedPath),
    dryRun,
  });

  console.log(
    JSON.stringify(
      {
        mode: dryRun ? "dry-run" : "applied",
        file: path.basename(resolvedPath),
        ...summary,
      },
      null,
      2,
    ),
  );
  if (summary.problems.length > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "Unexpected import error");
  process.exit(1);
});
