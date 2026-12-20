import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/supabase/database.types";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1];
    const value = m[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

interface StoredFile {
  bucket: string;
  path: string;
  sizeBytes: number;
}

async function listBucketFiles(sb: SupabaseClient<Database>, bucket: string, prefix = ""): Promise<StoredFile[]> {
  const out: StoredFile[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`storage.list(${bucket}, ${prefix}): ${error.message}`);
    if (!data || data.length === 0) break;
    for (const item of data) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
      const meta = item.metadata as { size?: number } | null;
      if (item.id === null || meta === null) {
        out.push(...(await listBucketFiles(sb, bucket, fullPath)));
      } else {
        out.push({ bucket, path: fullPath, sizeBytes: Number(meta.size ?? 0) });
      }
    }
    if (data.length < 1000) break;
  }
  return out;
}

async function findOrphanFiles(sb: SupabaseClient<Database>, files: StoredFile[]) {
  const referenced = new Set<string>();
  const [docFiles, fees, students] = await Promise.all([
    sb.from("document_files").select("storage_path"),
    sb.from("application_fees").select("receipt_path").not("receipt_path", "is", null),
    sb.from("students").select("photo_path").not("photo_path", "is", null),
  ]);
  for (const r of docFiles.data ?? []) referenced.add(r.storage_path);
  for (const r of fees.data ?? []) if (r.receipt_path) referenced.add(r.receipt_path);
  for (const r of students.data ?? []) if (r.photo_path) referenced.add(r.photo_path);

  const orphans = files.filter((f) => f.bucket === "student-files" && !referenced.has(f.path));
  const testPrefix = files.filter((f) => /(e2e|\[qa\]|rls|perf)/i.test(f.path));
  return { orphans, testPrefix, referencedCount: referenced.size };
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY");

  const sb = createClient<Database>(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: buckets, error: bErr } = await sb.storage.listBuckets();
  if (bErr) throw new Error(`listBuckets: ${bErr.message}`);

  const allFiles: StoredFile[] = [];
  console.log("=== STORAGE USAGE ===");
  for (const b of buckets ?? []) {
    const files = await listBucketFiles(sb, b.name);
    allFiles.push(...files);
    const bytes = files.reduce((s, f) => s + f.sizeBytes, 0);
    const mb = bytes / (1024 * 1024);
    console.log(`Bucket "${b.name}": ${files.length} file(s), ${mb.toFixed(3)} MB (${bytes} bytes)`);
  }

  const totalBytes = allFiles.reduce((s, f) => s + f.sizeBytes, 0);
  const totalMb = totalBytes / (1024 * 1024);
  const pctOf1Gb = (totalMb / 1024) * 100;
  console.log(`TOTAL STORAGE: ${allFiles.length} file(s), ${totalMb.toFixed(3)} MB (${pctOf1Gb.toFixed(2)}% of 1 GB free limit)`);

  const { orphans, testPrefix, referencedCount } = await findOrphanFiles(sb, allFiles);
  const orphanMb = orphans.reduce((s, f) => s + f.sizeBytes, 0) / (1024 * 1024);
  console.log(`\nReferenced paths in DB: ${referencedCount}`);
  console.log(`Orphan files in student-files: ${orphans.length} (${orphanMb.toFixed(3)} MB)`);
  for (const o of orphans.slice(0, 25)) console.log(`  [ORPHAN] ${o.path} (${o.sizeBytes} bytes)`);
  if (orphans.length > 25) console.log(`  ... and ${orphans.length - 25} more`);

  const testMb = testPrefix.reduce((s, f) => s + f.sizeBytes, 0) / (1024 * 1024);
  console.log(`Files matching test prefixes (e2e/[qa]/rls/perf): ${testPrefix.length} (${testMb.toFixed(3)} MB)`);
  if (pctOf1Gb > 70) {
    console.log("\nWARNING: Storage exceeds 70% of 1 GB free limit! Stop and ask before deleting.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
