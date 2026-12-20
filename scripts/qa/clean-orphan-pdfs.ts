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
    const value = m[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[m[1]]) process.env[m[1]] = value;
  }
}

interface StoredFile { path: string; sizeBytes: number; }

async function listAll(sb: SupabaseClient<Database>, prefix = ""): Promise<StoredFile[]> {
  const out: StoredFile[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from("student-files").list(prefix, { limit: 1000, offset });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    for (const item of data) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
      const meta = item.metadata as { size?: number } | null;
      if (item.id === null || meta === null) out.push(...(await listAll(sb, fullPath)));
      else out.push({ path: fullPath, sizeBytes: Number(meta.size ?? 0) });
    }
    if (data.length < 1000) break;
  }
  return out;
}

async function main() {
  loadEnvLocal();
  const sb = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const files = await listAll(sb);
  const referenced = new Set<string>();
  const [dFiles, fees, stus] = await Promise.all([
    sb.from("document_files").select("storage_path"),
    sb.from("application_fees").select("receipt_path").not("receipt_path", "is", null),
    sb.from("students").select("photo_path").not("photo_path", "is", null),
  ]);
  for (const r of dFiles.data ?? []) referenced.add(r.storage_path);
  for (const r of fees.data ?? []) if (r.receipt_path) referenced.add(r.receipt_path);
  for (const r of stus.data ?? []) if (r.photo_path) referenced.add(r.photo_path);

  const orphans = files.filter((f) => !referenced.has(f.path) && f.sizeBytes === 48 && f.path.endsWith(".pdf"));
  console.log(`Found ${orphans.length} unreferenced 48-byte PDF orphan(s) (total files=${files.length}, referenced=${referenced.size}).`);
  if (orphans.length === 0) return;

  const paths = orphans.map((o) => o.path);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await sb.storage.from("student-files").remove(paths.slice(i, i + 100));
    if (error) throw new Error(error.message);
  }
  console.log(`Deleted ${paths.length} orphan 48-byte PDF(s).`);
}

main().catch((err) => { console.error(err); process.exit(1); });
