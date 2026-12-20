import fs from "node:fs";
import path from "node:path";

const migDir = path.resolve(process.cwd(), "supabase/migrations");
const files = fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();

const createdTables = new Set<string>();
const rlsEnabledTables = new Set<string>();
const secDefWithoutSearchPath: string[] = [];
const anonGrants: string[] = [];
const fks: Array<{ table: string; col: string; file: string }> = [];
const indexedCols = new Set<string>();
const pks = new Set<string>();

for (const file of files) {
  const sql = fs.readFileSync(path.join(migDir, file), "utf8");

  for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s*\(([\s\S]*?)\n\);/gi)) {
    const tbl = m[1].toLowerCase();
    createdTables.add(tbl);
    const body = m[2];
    for (const line of body.split("\n")) {
      const colMatch = /^\s*([a-z0-9_]+)\s+.*\breferences\s+/i.exec(line);
      if (colMatch) {
        const col = colMatch[1].toLowerCase();
        fks.push({ table: tbl, col, file });
        if (/\bprimary\s+key\b/i.test(line) || /\bunique\b/i.test(line)) pks.add(`${tbl}.${col}`);
      }
      const pkLine = /^\s*primary\s+key\s*\(([^)]+)\)/i.exec(line);
      if (pkLine) {
        const firstCol = pkLine[1].split(",")[0].trim().toLowerCase();
        pks.add(`${tbl}.${firstCol}`);
      }
      const uqLine = /^\s*unique\s*\(([^)]+)\)/i.exec(line);
      if (uqLine) {
        const firstCol = uqLine[1].split(",")[0].trim().toLowerCase();
        indexedCols.add(`${tbl}.${firstCol}`);
      }
    }
  }

  for (const m of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s+enable\s+row\s+level\s+security/gi)) {
    rlsEnabledTables.add(m[1].toLowerCase());
  }

  for (const m of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s+add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z0-9_]+)\s+[^\n;]*\breferences\s+/gi)) {
    fks.push({ table: m[1].toLowerCase(), col: m[2].toLowerCase(), file });
  }

  for (const m of sql.matchAll(/create\s+(?:unique\s+)?index\s+(?:if\s+not\s+exists\s+)?[a-z0-9_]+\s+on\s+(?:public\.)?([a-z0-9_]+)(?:\s+using\s+[a-z0-9_]+)?\s*\(([^)]+)\)/gi)) {
    const tbl = m[1].toLowerCase();
    const cols = m[2].split(",").map((c) => c.trim().split(/\s+/)[0].replaceAll('"', "").toLowerCase());
    if (cols[0]) indexedCols.add(`${tbl}.${cols[0]}`);
  }

  for (const m of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z0-9_]+)\s*\([\s\S]*?\)\s*[\s\S]*?security\s+definer([\s\S]*?)(?:\$\$|\$function\$)/gi)) {
    const name = m[1].toLowerCase();
    const header = m[2];
    if (!/set\s+search_path\s*=/i.test(header)) {
      secDefWithoutSearchPath.push(`${name} (${file})`);
    }
  }

  for (const m of sql.matchAll(/grant\s+execute\s+on\s+function\s+[^\n;]*\bto\s+[^\n;]*\banon\b[^\n;]*/gi)) {
    anonGrants.push(`${file}: ${m[0].trim()}`);
  }
}

console.log(`Scanned ${files.length} migrations, ${createdTables.size} tables.`);
const missingRls = [...createdTables].filter((t) => !rlsEnabledTables.has(t)).sort();
console.log("\n=== TABLES WITHOUT RLS ===");
console.log(missingRls.length ? missingRls.join("\n") : "(none)");

console.log("\n=== SECURITY DEFINER WITHOUT SET search_path ===");
console.log(secDefWithoutSearchPath.length ? secDefWithoutSearchPath.join("\n") : "(none)");

console.log("\n=== EXPLICIT GRANT EXECUTE TO anon ===");
console.log(anonGrants.length ? anonGrants.join("\n") : "(none)");

console.log("\n=== FKs WITHOUT LEADING INDEX ===");
const missingIdx = fks.filter((fk) => !indexedCols.has(`${fk.table}.${fk.col}`) && !pks.has(`${fk.table}.${fk.col}`));
const seenFk = new Set<string>();
const uniqueMissing = missingIdx.filter((fk) => {
  const k = `${fk.table}.${fk.col}`;
  if (seenFk.has(k)) return false;
  seenFk.add(k);
  return true;
});
console.log(uniqueMissing.length ? uniqueMissing.map((x) => `${x.table}.${x.col} (${x.file})`).join("\n") : "(none)");
