import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../../src/lib/supabase/database.types";

export function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

export function createServiceClient(): SupabaseClient<Database> {
  return createClient<Database>(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function seedEmployeeStudentAndPassportChange({
  adminService,
  empId,
  empEmail,
  empPassword,
}: {
  adminService: SupabaseClient<Database>;
  empId: string;
  empEmail: string;
  empPassword: string;
}): Promise<string> {
  const empSupabase = createClient<Database>(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await empSupabase.auth.signInWithPassword({
    email: empEmail,
    password: empPassword,
  });

  const [{ data: countries }, { data: levels }] = await Promise.all([
    adminService.from("countries").select("id, code"),
    adminService.from("levels").select("id, code"),
  ]);
  const franceId = countries?.find((c) => c.code === "fr")?.id ?? "";
  const licenceId = levels?.find((l) => l.code === "licence")?.id ?? "";

  const { data: student, error: studErr } = await empSupabase
    .from("students")
    .insert({
      first_name: "Seif",
      last_name: "Trabelsi",
      passport_number: "PASSPORT_E2E_1111",
      country_id: franceId,
      level_id: licenceId,
      created_by: empId,
      assigned_to: empId,
    })
    .select("id")
    .single();
  if (studErr || !student) {
    throw new Error(`Failed creating E2E student: ${studErr?.message}`);
  }

  await empSupabase
    .from("students")
    .update({ passport_number: "PASSPORT_E2E_9999" })
    .eq("id", student.id);

  const { data: docs } = await empSupabase
    .from("student_documents")
    .select("id, document_types(code)")
    .eq("student_id", student.id);
  const passportDoc = docs?.find(
    (d) =>
      (d.document_types as unknown as { code: string } | null)?.code ===
      "passport",
  );
  if (!passportDoc) {
    throw new Error("Missing passport document on test student");
  }

  await empSupabase.from("document_files").insert({
    student_id: student.id,
    student_document_id: passportDoc.id,
    kind: "original",
    storage_path: `${student.id}/${passportDoc.id}/${crypto.randomUUID()}.pdf`,
    mime_type: "application/pdf",
    size: 512,
    uploaded_by: empId,
  });
  await empSupabase
    .from("student_documents")
    .update({ status: "received" })
    .eq("id", passportDoc.id);
  await empSupabase
    .from("student_documents")
    .update({ status: "validated" })
    .eq("id", passportDoc.id);

  return student.id;
}
