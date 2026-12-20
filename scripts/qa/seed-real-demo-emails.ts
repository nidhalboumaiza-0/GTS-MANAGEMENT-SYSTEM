import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { classifyPendingMatchedEmails } from "../../src/features/emails/ai/classify-job";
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

async function main() {
  loadEnvLocal();
  const clean = process.argv.includes("--clean");
  const sb = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (clean) {
    const { data: stus } = await sb.from("students").select("id").eq("note", "[qa-ai-demo]");
    const stuIds = (stus ?? []).map((s) => s.id);
    if (stuIds.length === 0) return console.log("No [qa-ai-demo] students found.");
    await sb.from("notifications").delete().in("student_id", stuIds);
    await sb.from("email_ai_changes").delete().in("student_id", stuIds);
    await sb.from("student_tasks").delete().in("student_id", stuIds);
    await sb.from("emails").delete().in("student_id", stuIds);
    await sb.from("applications").delete().in("student_id", stuIds);
    await sb.from("students").delete().in("id", stuIds);
    return console.log(`Cleaned ${stuIds.length} [qa-ai-demo] student(s) and related rows.`);
  }

  const [{ data: fr }, { data: master }, { data: admProf }, { data: uni }] = await Promise.all([
    sb.from("countries").select("id").eq("code", "fr").single(),
    sb.from("levels").select("id").eq("code", "master").single(),
    sb.from("profiles").select("id").eq("role", "admin").eq("is_active", true).limit(1).single(),
    sb.from("universities").select("id, name, email_domains").eq("is_active", true).limit(1).single(),
  ]);
  if (!fr || !master || !admProf || !uni) throw new Error("Missing reference rows");

  const { data: stu, error: se } = await sb.from("students").insert({
    first_name: "Nour",
    last_name: "Demo IA [qa]",
    email: "nour.qa.ai@example.com",
    country_id: fr.id,
    level_id: master.id,
    created_by: admProf.id,
    assigned_to: admProf.id,
    note: "[qa-ai-demo]",
  }).select("id").single();
  if (se || !stu) throw new Error(se?.message ?? "Failed creating demo student");

  const { data: app } = await sb.from("applications").insert({
    student_id: stu.id,
    university_id: uni.id,
    status: "submitted",
    created_by: admProf.id,
  }).select("id").single();

  const picks = [
    "01-fr-acceptance.json",
    "03-fr-docs-requested.json",
    "04-fr-payment-requested.json",
    "05-fr-interview.json",
    "32-prompt-injection-malicious.json",
  ];
  const fixturesDir = path.join(process.cwd(), "tests/fixtures/emails-real");
  for (let i = 0; i < picks.length; i += 1) {
    const fx = JSON.parse(fs.readFileSync(path.join(fixturesDir, picks[i]), "utf8"));
    await sb.from("emails").insert({
      message_id: `<qa-ai-demo-${i}-${Date.now()}@example.com>`,
      student_id: stu.id,
      application_id: i === 4 ? null : app?.id ?? null,
      sender: fx.sender,
      sender_name: fx.senderName,
      subject: `[qa] ${fx.subject}`,
      body_text: fx.body,
      received_at: new Date(Date.now() - (picks.length - i) * 3600_000).toISOString(),
      ai_status: "pending",
      review_status: "none",
    });
  }

  console.log(`Seeded student id=${stu.id} ("Nour Demo IA [qa]") with 5 pending emails. Running classifyPendingMatchedEmails...`);
  const summary = await classifyPendingMatchedEmails({ admin: sb });
  console.log("Classification result:", JSON.stringify(summary, null, 2));
  console.log(`Student URL: /fr/students/${stu.id}`);
  console.log("To clean later: npx tsx scripts/qa/seed-real-demo-emails.ts --clean");
}

main().catch((err) => { console.error(err); process.exit(1); });
