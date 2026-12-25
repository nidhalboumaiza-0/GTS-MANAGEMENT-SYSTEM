import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIG_DIR = path.resolve(process.cwd(), "supabase/migrations");
const INITPLAN_BASELINE = "20261220120000_qa_fixes_rls_indexes_suggestions.sql";
const GRANTS_BASELINE = "20261225050000_module19_table_grants.sql";

function scanMigrations() {
  const files = fs.readdirSync(MIG_DIR).filter((f) => f.endsWith(".sql")).sort();
  const createdTables = new Set<string>();
  const rlsEnabled = new Set<string>();
  const secDefMissingPath: string[] = [];
  const anonGrants: string[] = [];
  const fks: Array<{ table: string; col: string; file: string }> = [];
  const indexed = new Set<string>();
  const unwrappedPolicies: string[] = [];
  const missingTableGrants: string[] = [];

  for (const file of files) {
    const sql = fs.readFileSync(path.join(MIG_DIR, file), "utf8");
    const tablesInFile: string[] = [];
    for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s*\(([\s\S]*?)\n\);/gi)) {
      const tbl = m[1].toLowerCase();
      createdTables.add(tbl);
      tablesInFile.push(tbl);
      for (const line of m[2].split("\n")) {
        const cm = /^\s*([a-z0-9_]+)\s+.*\breferences\s+/i.exec(line);
        if (cm) {
          const col = cm[1].toLowerCase();
          fks.push({ table: tbl, col, file });
          if (/\bprimary\s+key\b|\bunique\b/i.test(line)) indexed.add(`${tbl}.${col}`);
        }
        const pm = /^\s*(?:primary\s+key|unique)\s*\(([^)]+)\)/i.exec(line);
        if (pm) indexed.add(`${tbl}.${pm[1].split(",")[0].trim().toLowerCase()}`);
      }
    }
    for (const m of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s+enable\s+row\s+level\s+security/gi)) {
      rlsEnabled.add(m[1].toLowerCase());
    }
    for (const m of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s+add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z0-9_]+)\s+[^\n;]*\breferences\s+/gi)) {
      fks.push({ table: m[1].toLowerCase(), col: m[2].toLowerCase(), file });
    }
    for (const m of sql.matchAll(/create\s+(?:unique\s+)?index\s+(?:if\s+not\s+exists\s+)?[a-z0-9_]+\s+on\s+(?:public\.)?([a-z0-9_]+)(?:\s+using\s+[a-z0-9_]+)?\s*\(([^)]+)\)/gi)) {
      const first = m[2].split(",")[0].trim().split(/\s+/)[0].replaceAll('"', "").toLowerCase();
      if (first) indexed.add(`${m[1].toLowerCase()}.${first}`);
    }
    for (const m of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z0-9_]+)\s*\([\s\S]*?\)\s*[\s\S]*?security\s+definer([\s\S]*?)(?:\$\$|\$function\$)/gi)) {
      if (!/set\s+search_path\s*=/i.test(m[2])) secDefMissingPath.push(`${m[1]} (${file})`);
    }
    for (const m of sql.matchAll(/grant\s+execute\s+on\s+function\s+[^\n;]*\bto\s+[^\n;]*\banon\b[^\n;]*/gi)) {
      anonGrants.push(`${file}: ${m[0].trim()}`);
    }
    if (file > INITPLAN_BASELINE) {
      for (const m of sql.matchAll(/create\s+policy\s+[\s\S]*?;/gi)) {
        const stmt = m[0];
        const stripped = stmt
          .replace(/\(\s*select\s+(?:public\.)?(?:is_admin|is_active_staff)\(\)\s*\)/gi, "")
          .replace(/\(\s*select\s+auth\.uid\(\)\s*\)/gi, "");
        if (/(?:public\.)?(?:is_admin|is_active_staff)\(\)|auth\.uid\(\)/i.test(stripped)) {
          unwrappedPolicies.push(`${file}: ${stmt.slice(0, 80)}`);
        }
      }
    }
    if (file > GRANTS_BASELINE && tablesInFile.length > 0) {
      for (const tbl of tablesInFile) {
        const hasRlsInFile = new RegExp(`alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:public\\.)?${tbl}\\s+enable\\s+row\\s+level\\s+security`, "i").test(sql);
        const hasGrantInFile = new RegExp(`grant\\s+[^;]*\\bon\\s+(?:table\\s+)?(?:public\\.)?${tbl}\\b`, "i").test(sql);
        if (!hasRlsInFile || !hasGrantInFile) {
          missingTableGrants.push(`${tbl} (${file})`);
        }
      }
    }
  }

  return {
    missingRls: [...createdTables].filter((t) => !rlsEnabled.has(t)),
    secDefMissingPath,
    anonGrants,
    missingFkIdx: fks.filter((fk) => !indexed.has(`${fk.table}.${fk.col}`)).map((x) => `${x.table}.${x.col} (${x.file})`),
    unwrappedPolicies,
    missingTableGrants,
  };
}

describe("SQL migration security & performance audit regression check", () => {
  it("keeps RLS enabled, search_path pinned, no anon grants, indexed FKs, InitPlan-wrapped policies, and explicit table GRANTs", () => {
    const res = scanMigrations();
    expect(res.missingRls).toEqual([]);
    expect(res.secDefMissingPath).toEqual([]);
    expect(res.anonGrants).toEqual([]);
    expect(res.missingFkIdx).toEqual([]);
    expect(res.unwrappedPolicies).toEqual([]);
    expect(res.missingTableGrants).toEqual([]);
  });

  it("includes explicit table grants migration for post-May-2026 Supabase defaults", () => {
    const grantsFile = path.join(MIG_DIR, GRANTS_BASELINE);
    expect(fs.existsSync(grantsFile)).toBe(true);
    const sql = fs.readFileSync(grantsFile, "utf8").toLowerCase();
    expect(sql).toContain("grant select, insert, update, delete on all tables in schema public to authenticated, service_role");
    expect(sql).toContain("revoke all on table public.student_credentials from authenticated");
    expect(sql).toContain("revoke all on table public.job_locks from authenticated");
    expect(sql).toContain("revoke all on all tables in schema public from anon");
  });

  it("includes full public-function anon lockdown and default privileges revoke (Point 7)", () => {
    const lockFile = path.join(MIG_DIR, "20261225040000_module19_lock_all_functions_and_health_rpc.sql");
    expect(fs.existsSync(lockFile)).toBe(true);
    const sql = fs.readFileSync(lockFile, "utf8").toLowerCase();
    expect(sql).toContain("revoke execute on function %s from public, anon");
    expect(sql).toContain("revoke execute on functions from public, anon");
    expect(sql).toContain("revoke execute on functions from public");
    expect(sql).toContain("get_admin_system_health_totals");
  });
});
