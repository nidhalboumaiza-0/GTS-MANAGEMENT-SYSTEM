import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";

const DEMO_TAG = "[demo]";
const PERF_TAG = "[demo:perf]";
const STORAGE_BUCKET = "student-files";
const TINY_PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF\n", "utf8");

interface NamesCatalog {
  demoEmployeeEmails: string[];
  firstNamesM: Array<{ fr: string; ar: string }>;
  firstNamesF: Array<{ fr: string; ar: string }>;
  lastNames: Array<{ fr: string; ar: string }>;
  cities: string[];
  rejectionReasons: string[];
}

const CATALOG = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "scripts/fake-data-names.json"), "utf8")) as NamesCatalog;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const value = match[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}

function parseCliArgs(argv: string[]) {
  let clean = false;
  let cleanPerfOnly = false;
  let count = 40;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--clean") clean = true;
    else if (arg === "--clean-perf") { clean = true; cleanPerfOnly = true; }
    else if (arg === "--count" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1]!, 10);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 5000) count = parsed;
      i += 1;
    }
  }
  return { clean, cleanPerfOnly, count, isPerf: count > 40 };
}

function buildDateMonthsAgo(monthsAgo: number, dayOffset: number): string {
  const now = new Date();
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1));
  const daysInMonth = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(Math.max(1 + (dayOffset % Math.min(daysInMonth, 27)), 1), daysInMonth);
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), day)).toISOString().slice(0, 10);
}

function encryptSecret(plaintext: string) {
  const key = Buffer.from((process.env.CREDENTIALS_ENCRYPTION_KEY ?? "").trim().replace(/^["']|["']$/g, ""), "base64");
  if (key.length !== 32) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return { ciphertext: enc.toString("base64"), iv: iv.toString("base64"), authTag: cipher.getAuthTag().toString("base64") };
}

async function cleanTaggedStudents(sb: SupabaseClient<Database>, perfOnly: boolean) {
  const pattern = perfOnly ? `${PERF_TAG}%` : `${DEMO_TAG}%`;
  const allIds: string[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await sb.from("students").select("id").like("note", pattern).range(from, from + 499);
    if (error) throw new Error(error.message);
    const batch = (data ?? []).map((r) => r.id);
    allIds.push(...batch);
    if (batch.length < 500) break;
  }
  if (allIds.length === 0) return console.log(`No tagged students found (${pattern}).`);

  const paths: string[] = [];
  for (let i = 0; i < allIds.length; i += 100) {
    const chunk = allIds.slice(i, i + 100);
    const [dFiles, fReceipts] = await Promise.all([
      sb.from("document_files").select("storage_path").in("student_id", chunk),
      sb.from("application_fees").select("receipt_path").in("student_id", chunk).not("receipt_path", "is", null),
    ]);
    for (const r of dFiles.data ?? []) paths.push(r.storage_path);
    for (const r of fReceipts.data ?? []) if (r.receipt_path) paths.push(r.receipt_path);
  }
  for (let i = 0; i < paths.length; i += 100) await sb.storage.from(STORAGE_BUCKET).remove(paths.slice(i, i + 100));
  for (let i = 0; i < allIds.length; i += 100) {
    const { error } = await sb.from("students").delete().in("id", allIds.slice(i, i + 100));
    if (error) throw new Error(error.message);
  }
  console.log(`Cleaned ${allIds.length} tagged student(s) and ${paths.length} Storage object(s) (${pattern}).`);
}

async function loadRefs(sb: SupabaseClient<Database>) {
  const [cRes, lRes, fRes, sRes, uRes, unRes, pRes, vRes, scRes] = await Promise.all([
    sb.from("countries").select("id").eq("is_active", true).order("sort_order"),
    sb.from("levels").select("id").eq("is_active", true).order("sort_order"),
    sb.from("study_fields").select("id").eq("is_active", true).order("sort_order"),
    sb.from("profiles").select("id, role, is_active").eq("is_active", true),
    sb.auth.admin.listUsers({ perPage: 200 }),
    sb.from("universities").select("id, country_id").eq("is_active", true).limit(300),
    sb.from("university_programs").select("id, university_id").limit(400),
    sb.from("visa_types").select("id, country_id").eq("is_active", true),
    sb.from("scholarships").select("id, country_id").eq("is_active", true),
  ]);
  const byEmail = new Map((uRes.data?.users ?? []).map((u) => [(u.email ?? "").toLowerCase(), u.id]));
  const activeSet = new Set((sRes.data ?? []).map((p) => p.id));
  const demo = CATALOG.demoEmployeeEmails.map((e) => byEmail.get(e)).filter((id): id is string => Boolean(id && activeSet.has(id)));
  const fallback = (sRes.data ?? []).filter((p) => p.role === "employee").map((p) => p.id);
  const assignees = demo.length > 0 ? demo : fallback.length > 0 ? fallback : [...activeSet];
  if (assignees.length === 0) throw new Error("No active staff found.");
  return { countries: cRes.data ?? [], levels: lRes.data ?? [], fields: fRes.data ?? [], assignees, universities: unRes.data ?? [], programs: pRes.data ?? [], visaTypes: vRes.data ?? [], scholarships: scRes.data ?? [] };
}

function buildRow(i: number, suffix: string, tag: string, isPerf: boolean, refs: Awaited<ReturnType<typeof loadRefs>>) {
  const fPool = i % 2 === 0 ? CATALOG.firstNamesM : CATALOG.firstNamesF;
  const f = fPool[i % fPool.length]!;
  const l = CATALOG.lastNames[(i * 3 + Math.floor(i / fPool.length)) % CATALOG.lastNames.length]!;
  const num8 = String(20000000 + ((i * 7919 + Number(suffix)) % 79999999)).padStart(8, "0");
  const slug = `${isPerf ? "perf" : "demo"}.${f.fr}.${l.fr}.${i + 1}`.toLowerCase().replace(/[^a-z0-9.]+/g, "");
  const assignee = refs.assignees[i % refs.assignees.length]!;
  return {
    first_name: f.fr,
    last_name: isPerf ? `${l.fr} P${i + 1}` : l.fr,
    name_ar: `${f.ar} ${l.ar}`,
    phone: `+216 ${num8.slice(0, 2)} ${num8.slice(2, 5)} ${num8.slice(5)}`,
    email: `${slug}@example.com`,
    application_email: i < 18 && !isPerf ? `apply.${slug}@example.com` : null,
    address: `${CATALOG.cities[i % CATALOG.cities.length]!}, Tunisia`,
    passport_number: `TN${String(100000 + ((i * 131 + Number(suffix)) % 899999))}`,
    passport_expiry: buildDateMonthsAgo(i % 9 === 0 ? -3 : -24, i),
    country_id: refs.countries[i % refs.countries.length]!.id,
    level_id: refs.levels[i % refs.levels.length]!.id,
    desired_study_field_id: refs.fields.length ? refs.fields[i % refs.fields.length]!.id : null,
    registered_on: buildDateMonthsAgo(i % 5, i),
    note: `${tag} Synthetic student #${i + 1}`,
    created_by: assignee,
    assigned_to: assignee,
    status: i % 10 === 9 ? ("archived" as const) : ("open" as const),
  };
}

async function enrichOneDemoStudent(sb: SupabaseClient<Database>, stu: { id: string; country_id: string; assigned_to: string }, refs: Awaited<ReturnType<typeof loadRefs>>, idx: number) {
  if (idx < 12) {
    const { data: docs } = await sb.from("student_documents").select("id").eq("student_id", stu.id).order("created_at");
    const docIds = (docs ?? []).map((d) => d.id);
    for (const docId of idx % 3 === 0 ? docIds : docIds.slice(0, 2)) {
      const storagePath = `${stu.id}/${docId}/${crypto.randomUUID()}.pdf`;
      const { error } = await sb.storage.from(STORAGE_BUCKET).upload(storagePath, TINY_PDF_BYTES, { contentType: "application/pdf" });
      if (error) continue;
      await sb.from("document_files").insert({ student_id: stu.id, student_document_id: docId, kind: "original", original_name: "demo_document.pdf", storage_path: storagePath, mime_type: "application/pdf", size: TINY_PDF_BYTES.length, uploaded_by: stu.assigned_to });
      await sb.from("student_documents").update({ status: "received" }).eq("id", docId);
      if (idx % 3 !== 1) await sb.from("student_documents").update({ status: "validated" }).eq("id", docId);
    }
    if (idx % 4 === 2 && docIds.length > 0) await sb.from("student_documents").update({ status: "rejected", rejection_reason: CATALOG.rejectionReasons[idx % CATALOG.rejectionReasons.length]! }).eq("id", docIds[docIds.length - 1]!);
  }
  const univ = refs.universities.find((u) => u.country_id === stu.country_id) ?? refs.universities[0];
  if (idx < 18 && univ) {
    const isTnd = idx % 3 === 0;
    const cur = isTnd ? "TND" : "EUR";
    const amt = isTnd ? 150000 : 8500;
    const prog = refs.programs.find((p) => p.university_id === univ.id);
    const statuses = ["preparing", "submitted", "accepted", "refused", "withdrawn"] as const;
    const { data: app } = await sb.from("applications").insert({ student_id: stu.id, university_id: univ.id, program_id: prog?.id ?? null, applied_on: buildDateMonthsAgo(idx % 5, idx), is_free: idx % 5 === 4, expected_fee_amount: idx % 5 === 4 ? null : amt, expected_fee_currency: idx % 5 === 4 ? null : cur, status: statuses[idx % 5]!, created_by: stu.assigned_to }).select("id").single();
    if (app && idx < 10) {
      await sb.from("application_fees").insert({ student_id: stu.id, application_id: app.id, amount: amt, currency: cur, paid_on: buildDateMonthsAgo(idx % 3, idx + 2), paid_by: stu.assigned_to, recorded_by: stu.assigned_to });
      if (idx % 2 === 0) await sb.from("student_payments").insert({ student_id: stu.id, amount: isTnd ? 100000 : 5000, currency: cur, received_on: buildDateMonthsAgo(idx % 2, idx + 4), recorded_by: stu.assigned_to });
    }
  }
  if (idx < 6) {
    const vt = refs.visaTypes.find((v) => v.country_id === stu.country_id) ?? refs.visaTypes[0];
    if (vt) {
      const { data: vf } = await sb.from("student_files").insert({ student_id: stu.id, kind: "visa", country_id: vt.country_id, visa_type_id: vt.id, created_by: stu.assigned_to }).select("id").single();
      const { data: vr } = vf ? await sb.from("visa_requirements").select("document_type_id").eq("country_id", vt.country_id).eq("visa_type_id", vt.id) : { data: null };
      if (vf && vr?.length) await sb.from("student_documents").insert(vr.map((r) => ({ student_id: stu.id, student_file_id: vf.id, document_type_id: r.document_type_id, is_required: true, needs_translation: false })));
    }
    const sch = refs.scholarships.find((s) => s.country_id === stu.country_id) ?? refs.scholarships[0];
    if (sch && idx % 2 === 0) {
      const { data: sf } = await sb.from("student_files").insert({ student_id: stu.id, kind: "scholarship", country_id: sch.country_id ?? stu.country_id, scholarship_id: sch.id, created_by: stu.assigned_to }).select("id").single();
      const { data: sr } = sf ? await sb.from("scholarship_requirements").select("document_type_id").eq("scholarship_id", sch.id) : { data: null };
      if (sf && sr?.length) await sb.from("student_documents").insert(sr.map((r) => ({ student_id: stu.id, student_file_id: sf.id, document_type_id: r.document_type_id, is_required: true, needs_translation: false })));
    }
    const enc = encryptSecret(`DemoApply!${2026 + idx}#`);
    if (enc) await sb.from("student_credentials").upsert({ student_id: stu.id, email: `apply.demo.${idx + 1}@example.com`, encrypted_password: enc.ciphertext, iv: enc.iv, auth_tag: enc.authTag, updated_by: stu.assigned_to }, { onConflict: "student_id" });
  }
}

async function main() {
  loadEnvLocal();
  const opts = parseCliArgs(process.argv.slice(2));
  const sb = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
  if (opts.clean) return cleanTaggedStudents(sb, opts.cleanPerfOnly);

  const tag = opts.isPerf ? PERF_TAG : DEMO_TAG;
  const refs = await loadRefs(sb);
  const suffix = Date.now().toString().slice(-4);
  const inserted: Array<{ id: string; country_id: string; assigned_to: string }> = [];

  for (let start = 0; start < opts.count; start += 50) {
    const end = Math.min(start + 50, opts.count);
    const batch = Array.from({ length: end - start }, (_, k) => buildRow(start + k, suffix, tag, opts.isPerf, refs));
    const { data, error } = await sb.from("students").insert(batch).select("id, country_id, assigned_to");
    if (error) throw new Error(error.message);
    inserted.push(...(data ?? []));
  }
  console.log(`Inserted ${inserted.length} tagged student(s) (${tag}).`);
  if (!opts.isPerf) {
    for (let i = 0; i < inserted.length; i += 1) await enrichOneDemoStudent(sb, inserted[i]!, refs, i);
    console.log("Demo enrichments complete.");
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
