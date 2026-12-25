import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";
import type { VisaScholarshipImportSummary } from "../src/features/visa-scholarships/importer";
import { confirmTargetSupabase } from "./lib/confirm-target.mjs";

interface RegisterHookContext {
  parentURL?: string;
}
type ResolveHookNext = (specifier: string, context: RegisterHookContext) => unknown;

function enableExtensionlessTsResolution() {
  const modApi = Module as unknown as {
    registerHooks?: (hooks: {
      resolve: (specifier: string, context: RegisterHookContext, next: ResolveHookNext) => unknown;
    }) => void;
  };
  modApi.registerHooks?.({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith(".") && !path.extname(specifier) && context.parentURL?.startsWith("file:")) {
        const parentPath = fileURLToPath(context.parentURL);
        const candidate = path.resolve(path.dirname(parentPath), `${specifier}.ts`);
        if (fs.existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function parseCliArgs(argv: string[]) {
  let basePath = "supabase/data/tunisian_student_visa_scholarships.json";
  let additionsPath = "supabase/data/tunisian_student_visa_scholarships_additions_2026-12-18.json";
  let dryRun = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--base" && argv[i + 1]) basePath = argv[++i];
    else if (arg === "--additions" && argv[i + 1]) additionsPath = argv[++i];
  }
  return { basePath, additionsPath, dryRun };
}

async function main() {
  loadEnvLocal();
  enableExtensionlessTsResolution();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local.");
    process.exit(1);
  }

  const { basePath, additionsPath, dryRun } = parseCliArgs(process.argv.slice(2));
  if (!dryRun) {
    const confirmed = await confirmTargetSupabase({
      url,
      actionLabel: `Import visa & scholarships from ${path.basename(basePath)} + ${path.basename(additionsPath)}`,
      argv: process.argv.slice(2),
    });
    if (!confirmed) process.exit(1);
  }
  const resolvedBase = path.resolve(process.cwd(), basePath);
  const resolvedAdditions = path.resolve(process.cwd(), additionsPath);
  if (!fs.existsSync(resolvedBase) || !fs.existsSync(resolvedAdditions)) {
    console.error("Input JSON file(s) not found.");
    process.exit(1);
  }

  const baseJson = JSON.parse(fs.readFileSync(resolvedBase, "utf8")) as unknown;
  const additionsJson = JSON.parse(fs.readFileSync(resolvedAdditions, "utf8")) as unknown;
  const importerUrl = pathToFileURL(
    path.resolve(process.cwd(), "src/features/visa-scholarships/importer.ts"),
  ).href;
  const importerMod = (await import(importerUrl)) as {
    runVisaScholarshipImport: (opts: {
      supabase: ReturnType<typeof createClient<Database>>;
      baseJson: unknown;
      additionsJson: unknown;
      dryRun?: boolean;
    }) => Promise<VisaScholarshipImportSummary>;
  };

  const supabase = createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const summary = await importerMod.runVisaScholarshipImport({ supabase, baseJson, additionsJson, dryRun });
  console.log(JSON.stringify({ mode: dryRun ? "dry-run" : "applied", ...summary }, null, 2));
  if (summary.problems.length > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "Unexpected import error");
  process.exit(1);
});
