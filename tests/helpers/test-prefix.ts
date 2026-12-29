import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { shouldDeleteAccount } from "../../scripts/lib/test-account-rules";

export const TEST_PREFIX = "zz_test_";
export const TEST_EMAIL_PREFIX = "zz-test-";

export function makeTestTag(label: string, runId: number): string {
  const clean = label.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  return `${TEST_PREFIX}${clean}_${runId}`;
}

export function makeTestEmail(tag: string, role: string, runId: number): string {
  const cleanTag = tag.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const cleanRole = role.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  return `${TEST_EMAIL_PREFIX}${cleanTag}-${cleanRole}-${runId}@example.com`;
}

export function assertNoDbError(
  label: string,
  error: { message: string } | null | undefined,
): void {
  if (error) {
    throw new Error(`[DB error in ${label}] ${error.message}`);
  }
}

export interface LeftoverCheckReport {
  total: number;
  byTable: Record<string, number>;
}

async function countIlike(
  sb: SupabaseClient<Database>,
  table: keyof Database["public"]["Tables"],
  column: string,
  pattern: string,
): Promise<number> {
  const { count, error } = await sb
    .from(table)
    .select("*", { count: "exact", head: true })
    .ilike(column, pattern);
  assertNoDbError(`${String(table)}.${column} leftover count`, error);
  return count ?? 0;
}

export async function countTestPrefixLeftovers(
  adminService: SupabaseClient<Database>,
): Promise<LeftoverCheckReport> {
  const pat = `${TEST_PREFIX}%`;
  const checks: Array<[string, Promise<number>]> = [
    ["countries", countIlike(adminService, "countries", "code", pat)],
    ["levels", countIlike(adminService, "levels", "code", pat)],
    ["document_types", countIlike(adminService, "document_types", "code", pat)],
    ["study_fields", countIlike(adminService, "study_fields", "code", pat)],
    ["universities", countIlike(adminService, "universities", "name", pat)],
    ["university_programs", countIlike(adminService, "university_programs", "name", pat)],
    ["visa_types", countIlike(adminService, "visa_types", "visa_type", pat)],
    ["scholarships", countIlike(adminService, "scholarships", "name", pat)],
    ["pdf_form_templates", countIlike(adminService, "pdf_form_templates", "name", pat)],
    ["reply_templates", countIlike(adminService, "reply_templates", "name", pat)],
    ["dismissed_university_domains", countIlike(adminService, "dismissed_university_domains", "domain", pat)],
    ["students", countIlike(adminService, "students", "last_name", pat)],
    ["emails", countIlike(adminService, "emails", "message_id", `%${TEST_PREFIX}%`)],
    ["chat_threads", countIlike(adminService, "chat_threads", "title", pat)],
  ];

  const resolved = await Promise.all(checks.map(async ([k, p]) => [k, await p] as const));
  const byTable: Record<string, number> = Object.fromEntries(resolved);

  // Also check unprotected ephemeral test auth accounts
  let ephemeralUsers = 0;
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await adminService.auth.admin.listUsers({ page, perPage: 200 });
    assertNoDbError("auth.admin.listUsers leftover count", error);
    for (const u of data.users) {
      if (shouldDeleteAccount({ id: u.id, email: u.email ?? "" })) {
        ephemeralUsers += 1;
      }
    }
    if (data.users.length < 200) break;
  }
  byTable.auth_users = ephemeralUsers;

  const total = Object.values(byTable).reduce((acc, n) => acc + n, 0);
  return { total, byTable };
}

export async function assertZeroTestPrefixLeftovers(
  adminService: SupabaseClient<Database>,
): Promise<void> {
  const report = await countTestPrefixLeftovers(adminService);
  if (report.total > 0) {
    const nonZero = Object.entries(report.byTable)
      .filter(([, n]) => n > 0)
      .map(([t, n]) => `${t}=${n}`)
      .join(", ");
    throw new Error(`Test prefix leftovers detected (${report.total} total): ${nonZero}`);
  }
}
