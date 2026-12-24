import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const target = path.resolve(process.cwd(), "src/lib/supabase/database.types.ts");
const tmpFile = path.join(os.tmpdir(), `gts-db-types-${Date.now()}.ts`);

const res = spawnSync("npx", ["supabase", "gen", "types", "typescript", "--remote"], {
  encoding: "utf8",
  shell: true,
  maxBuffer: 25 * 1024 * 1024,
});

if (res.status !== 0 || !res.stdout || !res.stdout.includes("export type Database")) {
  const errText = (res.stderr || res.stdout || "Unknown error").slice(0, 600);
  console.error(`Failed generating database types (status ${res.status}):\n${errText}`);
  process.exit(res.status || 1);
}

fs.writeFileSync(tmpFile, res.stdout, "utf8");
fs.copyFileSync(tmpFile, target);
fs.unlinkSync(tmpFile);
console.log(`Updated ${target} (${Buffer.byteLength(res.stdout, "utf8")} bytes).`);
