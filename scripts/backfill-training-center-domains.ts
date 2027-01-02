import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { TRAINING_CENTER_KIND } from "../src/features/universities/catalog-kinds";
import { extractDomain, extractUrlHostname, isOrganizationalDomain } from "../src/features/emails/domain-safety";

const ENV_FILE = path.resolve(process.cwd(), ".env.local");

function loadEnvLocal() {
  if (!fs.existsSync(ENV_FILE)) return;
  for (const line of fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
}

export function deriveCentreEmailDomains(contactEmail: string | null, websiteUrl: string | null): string[] {
  const out = new Set<string>();
  const emailDom = extractDomain(contactEmail);
  if (emailDom && isOrganizationalDomain(emailDom)) out.add(emailDom);
  const webDom = extractUrlHostname(websiteUrl);
  if (webDom && isOrganizationalDomain(webDom)) out.add(webDom);
  return [...out].sort();
}

async function main() {
  loadEnvLocal();
  const apply = process.argv.includes("--yes");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: rows, error } = await admin
    .from("universities")
    .select("id, name, contact_email, website_url, email_domains")
    .eq("kind", TRAINING_CENTER_KIND)
    .order("name", { ascending: true });
  if (error) throw new Error(`Failed loading training centres: ${error.message}`);

  const domainOwners = new Map<string, string[]>();
  let updated = 0;
  let unchanged = 0;
  let skippedEmpty = 0;

  for (const row of rows ?? []) {
    const derived = deriveCentreEmailDomains(row.contact_email, row.website_url);
    const existing = ((row.email_domains ?? []) as string[]).map((d) => d.trim().toLowerCase()).filter(Boolean);
    const merged = [...new Set([...existing, ...derived])].sort();
    for (const d of merged) domainOwners.set(d, [...(domainOwners.get(d) ?? []), row.name]);

    if (merged.length === 0) {
      skippedEmpty += 1;
      continue;
    }
    const existingSorted = [...new Set(existing)].sort();
    if (JSON.stringify(merged) === JSON.stringify(existingSorted)) {
      unchanged += 1;
      continue;
    }
    if (apply) {
      const { error: updErr } = await admin.from("universities").update({ email_domains: merged }).eq("id", row.id);
      if (updErr) throw new Error(`Failed updating ${row.name}: ${updErr.message}`);
    }
    updated += 1;
  }

  const shared = [...domainOwners.entries()].filter(([, names]) => names.length > 1).sort((a, b) => b[1].length - a[1].length);
  console.log(JSON.stringify({
    mode: apply ? "apply" : "dry-run",
    totalCentres: (rows ?? []).length,
    updated,
    unchanged,
    skippedEmpty,
    sharedDomainCount: shared.length,
    sharedDomains: shared.map(([domain, names]) => ({ domain, count: names.length })),
  }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("backfill-training-center-domains.ts")) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
