import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import {
  isCandidateTestEmail,
  isProtectedPermanentAccount,
  shouldDeleteAccount,
} from "./lib/test-account-rules";

interface CandidateAccount {
  id: string;
  email: string;
  role: string;
  fullName: string;
  isProtected: boolean;
  shouldDelete: boolean;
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

function createServiceClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  }
  return createClient<Database>(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function listMatchingAccounts(client: SupabaseClient<Database>): Promise<CandidateAccount[]> {
  const users: Array<{ id: string; email?: string }> = [];
  for (let page = 1; page <= 25; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    users.push(...data.users);
    if (data.users.length < 200) break;
  }

  const matched = users.filter((u) => isCandidateTestEmail(u.email ?? ""));
  const ids = matched.map((u) => u.id);
  const { data: profiles, error: profErr } = ids.length
    ? await client.from("profiles").select("id, full_name, role").in("id", ids)
    : { data: [], error: null };
  if (profErr) throw new Error(`profiles query failed: ${profErr.message}`);
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  return matched
    .map((u) => {
      const p = profileById.get(u.id);
      const email = u.email ?? "";
      const role = p?.role ?? "unknown";
      const fullName = p?.full_name ?? "";
      const isProtected = isProtectedPermanentAccount({ id: u.id, email });
      return {
        id: u.id,
        email,
        role,
        fullName,
        isProtected,
        shouldDelete: shouldDeleteAccount({ id: u.id, email, role, fullName }),
      };
    })
    .sort((a, b) => a.email.localeCompare(b.email));
}

async function deleteAccountSafely(
  client: SupabaseClient<Database>,
  account: CandidateAccount,
  deleteIds: Set<string>,
) {
  if (isProtectedPermanentAccount(account)) {
    throw new Error(`Refusing to delete protected permanent account ${account.email}`);
  }
  const { data: createdStudents, error: csErr } = await client
    .from("students")
    .select("id, assigned_to")
    .eq("created_by", account.id);
  if (csErr) throw new Error(`students check failed: ${csErr.message}`);

  for (const s of createdStudents ?? []) {
    if (!deleteIds.has(s.assigned_to)) {
      const { error: updErr } = await client
        .from("students")
        .update({ created_by: s.assigned_to })
        .eq("id", s.id);
      if (updErr) throw new Error(`reassign created_by failed: ${updErr.message}`);
    }
  }

  const delPay = await client.from("student_payments").delete().eq("recorded_by", account.id);
  if (delPay.error) throw new Error(`student_payments delete failed: ${delPay.error.message}`);
  const delFee = await client.from("application_fees").delete().eq("recorded_by", account.id);
  if (delFee.error) throw new Error(`application_fees delete failed: ${delFee.error.message}`);
  const delStu = await client
    .from("students")
    .delete()
    .or(`created_by.eq.${account.id},assigned_to.eq.${account.id}`);
  if (delStu.error) throw new Error(`students delete failed: ${delStu.error.message}`);
  const delProf = await client.from("profiles").delete().eq("id", account.id);
  if (delProf.error) throw new Error(`profiles delete failed: ${delProf.error.message}`);
  const { error } = await client.auth.admin.deleteUser(account.id);
  if (error) {
    throw new Error(`Failed deleting ${account.email} (${account.id}): ${error.message}`);
  }
}

function printAccountList(heading: string, accounts: CandidateAccount[]) {
  console.log(`\n${heading} (${accounts.length}):`);
  if (accounts.length === 0) {
    console.log("  (none)");
    return;
  }
  for (const a of accounts) {
    const tag = a.isProtected ? "PROTECTED" : a.shouldDelete ? "DELETE   " : "KEEP     ";
    console.log(`  [${tag}] ${a.email} | role=${a.role} | full_name="${a.fullName}" | id=${a.id}`);
  }
}

async function main() {
  loadEnvLocal();
  const confirm = process.argv.includes("--confirm");
  const client = createServiceClient();

  const before = await listMatchingAccounts(client);
  printAccountList("Matching test-prefixed accounts BEFORE", before);

  if (!confirm) {
    console.log("\nDry run only. Pass --confirm to delete matching ephemeral test accounts.");
    return;
  }

  const targets = before.filter((a) => a.shouldDelete);
  const deleteIds = new Set(targets.map((t) => t.id));
  for (const acc of targets) {
    await deleteAccountSafely(client, acc, deleteIds);
  }
  console.log(`\nDeleted ${targets.length} test account(s).`);

  const after = await listMatchingAccounts(client);
  printAccountList("Matching test-prefixed accounts AFTER", after);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
