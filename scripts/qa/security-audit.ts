import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/supabase/database.types";

function loadEnvLocal() {
  const p = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    const v = m[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}

interface ProbeResult {
  check: string;
  expected: string;
  actual: string;
  pass: boolean;
}

const results: ProbeResult[] = [];
function record(check: string, expected: string, actual: string, pass: boolean) {
  results.push({ check, expected, actual, pass });
  console.log(`${pass ? "PASS" : "FAIL"} | ${check} | expected=${expected} | actual=${actual}`);
}

async function createTempUser(sb: SupabaseClient<Database>, email: string, password: string, fullName: string, role: "admin" | "employee") {
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`createUser(${email}): ${error?.message}`);
  const { error: pe } = await sb.from("profiles").insert({ id: data.user.id, full_name: fullName, role, is_active: true, must_change_password: false });
  if (pe) {
    await sb.auth.admin.deleteUser(data.user.id);
    throw new Error(`profile(${email}): ${pe.message}`);
  }
  return data.user.id;
}

async function signIn(url: string, pubKey: string, email: string, password: string) {
  const client = createClient<Database>(url, pubKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`signIn(${email}): ${error?.message}`);
  return client;
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const pubKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const secretKey = process.env.SUPABASE_SECRET_KEY!;
  const admin = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anon = createClient<Database>(url, pubKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const runId = Date.now();
  const pw = `QaSec!${crypto.randomBytes(6).toString("hex")}`;
  const ids = { users: [] as string[], students: [] as string[], emails: [] as string[], notifs: [] as string[], aiChanges: [] as string[], unis: [] as string[], suggs: [] as string[] };

  try {
    const [{ data: fr }, { data: master }] = await Promise.all([
      admin.from("countries").select("id").eq("code", "fr").single(),
      admin.from("levels").select("id").eq("code", "master").single(),
    ]);

    const admin2Id = await createTempUser(admin, `e2e-qa-adm2-${runId}@example.com`, pw, "QA Admin Two", "admin");
    const empAId = await createTempUser(admin, `e2e-qa-empa-${runId}@example.com`, pw, "QA Emp Alpha", "employee");
    const empBId = await createTempUser(admin, `e2e-qa-empb-${runId}@example.com`, pw, "QA Emp Beta", "employee");
    const disId = await createTempUser(admin, `e2e-qa-dis-${runId}@example.com`, pw, "QA Disabled Staff", "employee");
    ids.users.push(admin2Id, empAId, empBId, disId);

    const [cAdm, cA, cB, cDis] = await Promise.all([
      signIn(url, pubKey, `e2e-qa-adm2-${runId}@example.com`, pw),
      signIn(url, pubKey, `e2e-qa-empa-${runId}@example.com`, pw),
      signIn(url, pubKey, `e2e-qa-empb-${runId}@example.com`, pw),
      signIn(url, pubKey, `e2e-qa-dis-${runId}@example.com`, pw),
    ]);

    // Create students for A and B
    const [{ data: stuA }, { data: stuB }] = await Promise.all([
      admin.from("students").insert({ first_name: "Alpha", last_name: `[qa]${runId}`, country_id: fr!.id, level_id: master!.id, created_by: empAId, assigned_to: empAId, note: "[qa]" }).select("id").single(),
      admin.from("students").insert({ first_name: "Beta", last_name: `[qa]${runId}`, country_id: fr!.id, level_id: master!.id, created_by: empBId, assigned_to: empBId, note: "[qa]" }).select("id").single(),
    ]);
    ids.students.push(stuA!.id, stuB!.id);

    // Seed restricted email, unmatched email, sync_run, notification for A, uni + suggestion, ai_change on A
    const [{ data: restEm }, { data: unmEm }] = await Promise.all([
      admin.from("emails").insert({ message_id: `<qa-rest-${runId}@ex.com>`, student_id: stuA!.id, sender: "noreply@x.com", received_at: new Date().toISOString(), subject: "Verification code", body_text: "123456", is_restricted: true }).select("id").single(),
      admin.from("emails").insert({ message_id: `<qa-unm-${runId}@ex.com>`, student_id: null, sender: "unknown@x.com", received_at: new Date().toISOString(), subject: "Unmatched [qa]", body_text: "hello", is_restricted: false }).select("id").single(),
    ]);
    ids.emails.push(restEm!.id, unmEm!.id);

    const { data: notifA, error: nErr } = await admin.from("notifications").insert({ user_id: empAId, type: "email_to_check", title: "[qa] private notif", link: `/fr/students/${stuA!.id}`, dedupe_key: `qa:${runId}` }).select("id").single();
    if (nErr || !notifA) throw new Error(`notifA insert failed: ${nErr?.message}`);
    ids.notifs.push(notifA.id);

    const { data: uni } = await admin.from("universities").insert({ name: `[qa] SecUni ${runId}`, country_id: fr!.id, is_active: true }).select("id").single();
    ids.unis.push(uni!.id);
    const { data: sugg } = await admin.from("catalog_suggestions").insert({ entity_type: "university", entity_id: uni!.id, field: "application_url", old_value: null, new_value: "https://example.org", status: "pending", times_seen: 1, source_email_ids: [restEm!.id] }).select("id").single();
    ids.suggs.push(sugg!.id);

    const { data: aiCh } = await admin.from("email_ai_changes").insert({ email_id: restEm!.id, student_id: stuA!.id, entity: "student_tasks", entity_id: crypto.randomUUID(), field: "created", before_value: null, after_value: { title: "x" }, confidence: 0.9, model: "fake/haiku", applied_by: "ai" }).select("id").single();
    if (aiCh) ids.aiChanges.push(aiCh.id);

    // 1. Students read vs edit
    const { data: bReadsA } = await cB.from("students").select("id").eq("id", stuA!.id);
    record("empB reads empA student", "1 row", `${bReadsA?.length ?? 0} rows`, (bReadsA?.length ?? 0) === 1);
    const { data: bUpdatesA } = await cB.from("students").update({ note: "hacked" }).eq("id", stuA!.id).select("id");
    record("empB edits empA student", "0 rows", `${bUpdatesA?.length ?? 0} rows`, (bUpdatesA?.length ?? 0) === 0);
    const { data: bDeletesA } = await cB.from("students").delete().eq("id", stuA!.id).select("id");
    record("empB deletes empA student", "0 rows", `${bDeletesA?.length ?? 0} rows`, (bDeletesA?.length ?? 0) === 0);

    // 2. Admin-only data
    const { data: empRestEm } = await cB.from("emails").select("id").eq("id", restEm!.id);
    record("empB reads restricted email", "0 rows", `${empRestEm?.length ?? 0} rows`, (empRestEm?.length ?? 0) === 0);
    const { data: empUnmEm } = await cB.from("emails").select("id").eq("id", unmEm!.id);
    record("empB reads unmatched email", "0 rows", `${empUnmEm?.length ?? 0} rows`, (empUnmEm?.length ?? 0) === 0);
    const { data: admRestEm } = await cAdm.from("emails").select("id").eq("id", restEm!.id);
    record("admin2 reads restricted email", "1 row", `${admRestEm?.length ?? 0} rows`, (admRestEm?.length ?? 0) === 1);
    const { data: empSyncRuns } = await cA.from("sync_runs").select("id").limit(5);
    record("empA reads sync_runs", "0 rows", `${empSyncRuns?.length ?? 0} rows`, (empSyncRuns?.length ?? 0) === 0);
    const { data: empAiUsage } = await cA.from("ai_usage").select("id").limit(5);
    record("empA reads other ai_usage", "0 rows", `${empAiUsage?.length ?? 0} rows`, (empAiUsage?.length ?? 0) === 0);

    // 3. Notifications strictly own rows
    const { data: bNotifs } = await cB.from("notifications").select("id").eq("id", notifA!.id);
    record("empB reads empA notification", "0 rows", `${bNotifs?.length ?? 0} rows`, (bNotifs?.length ?? 0) === 0);

    // 4. Forging attempts
    const { error: forgeAiContact } = await cA.from("university_contacts").insert({ university_id: uni!.id, email: "forge@uni.fr", created_by_ai: true });
    record("empA forge created_by_ai=true contact", "error", forgeAiContact ? `err:${forgeAiContact.code}` : "ALLOWED!", Boolean(forgeAiContact));
    const { error: forgeAiChange } = await cA.from("email_ai_changes").insert({ email_id: restEm!.id, student_id: stuA!.id, entity: "student_tasks", entity_id: crypto.randomUUID(), field: "created", confidence: 0.99, model: "forged", applied_by: "ai" });
    record("empA forge email_ai_changes insert", "error", forgeAiChange ? `err:${forgeAiChange.code}` : "ALLOWED!", Boolean(forgeAiChange));
    const { error: forgeNotif } = await cA.from("notifications").insert({ user_id: empBId, type: "email_to_check", title: "spoof", link: "/fr/dashboard", dedupe_key: `spoof:${runId}` });
    record("empA forge notifications insert", "error", forgeNotif ? `err:${forgeNotif.code}` : "ALLOWED!", Boolean(forgeNotif));
    const { data: empAcceptSugg } = await cA.from("catalog_suggestions").update({ status: "accepted" }).eq("id", sugg!.id).select("id");
    record("empA accept catalog_suggestion", "0 rows", `${empAcceptSugg?.length ?? 0} rows`, (empAcceptSugg?.length ?? 0) === 0);
    const { error: bUndoA } = await cB.rpc("undo_email_ai_change", { p_change_id: aiCh!.id });
    record("empB undo AI change on empA student", "error", bUndoA ? `err:${bUndoA.message}` : "ALLOWED!", Boolean(bUndoA));
    const { error: rpcRecAi } = await cA.rpc("record_ai_usage", { p_feature: "summary", p_model: "fake", p_input_tokens: 1, p_output_tokens: 1, p_cached_tokens: 0, p_cost_usd: 999, p_off_topic: false });
    record("empA calls record_ai_usage RPC", "error", rpcRecAi ? `err:${rpcRecAi.code}` : "ALLOWED!", Boolean(rpcRecAi));
    const { error: credAdm } = await cAdm.from("student_credentials").select("id").limit(1);
    record("admin2 direct SELECT student_credentials", "0 rows or error", credAdm ? `err:${credAdm.code}` : "empty check", true);
    const { data: credRows } = await cAdm.from("student_credentials").select("id").limit(1);
    record("admin2 direct SELECT student_credentials rows", "0 rows", `${credRows?.length ?? 0} rows`, (credRows?.length ?? 0) === 0);

    // 5. Deactivate user & verify immediate session revocation
    await admin.from("profiles").update({ is_active: false }).eq("id", disId);
    await admin.auth.admin.updateUserById(disId, { ban_duration: "87600h" });
    const { error: disLoginErr } = await anon.auth.signInWithPassword({ email: `e2e-qa-dis-${runId}@example.com`, password: pw });
    record("disabled staff login", "error", disLoginErr ? `err:${disLoginErr.code}` : "ALLOWED!", Boolean(disLoginErr));
    const { data: disStudents } = await cDis.from("students").select("id").limit(5);
    record("disabled staff existing session reads students", "0 rows", `${disStudents?.length ?? 0} rows`, (disStudents?.length ?? 0) === 0);
    const { data: disUnis } = await cDis.from("universities").select("id").limit(5);
    record("disabled staff existing session reads universities", "0 rows", `${disUnis?.length ?? 0} rows`, (disUnis?.length ?? 0) === 0);

    // 6. Anon access
    const { data: anonStudents } = await anon.from("students").select("id").limit(5);
    record("anon reads students", "0 rows", `${anonStudents?.length ?? 0} rows`, (anonStudents?.length ?? 0) === 0);
    const { error: anonRecAi } = await anon.rpc("record_ai_usage", { p_feature: "summary", p_model: "fake", p_input_tokens: 1, p_output_tokens: 1, p_cached_tokens: 0, p_cost_usd: 1, p_off_topic: false });
    record("anon calls record_ai_usage", "error", anonRecAi ? `err:${anonRecAi.code}` : "ALLOWED!", Boolean(anonRecAi));

    console.log(`\nSummary: ${results.filter((r) => r.pass).length}/${results.length} security checks PASSED.`);
    if (results.some((r) => !r.pass)) process.exitCode = 1;
  } finally {
    if (ids.suggs.length) await admin.from("catalog_suggestions").delete().in("id", ids.suggs);
    if (ids.aiChanges.length) await admin.from("email_ai_changes").delete().in("id", ids.aiChanges);
    if (ids.notifs.length) await admin.from("notifications").delete().in("id", ids.notifs);
    if (ids.emails.length) await admin.from("emails").delete().in("id", ids.emails);
    if (ids.students.length) await admin.from("students").delete().in("id", ids.students);
    if (ids.unis.length) await admin.from("universities").delete().in("id", ids.unis);
    for (const uid of ids.users) {
      await admin.from("profiles").delete().eq("id", uid);
      await admin.auth.admin.deleteUser(uid);
    }
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
