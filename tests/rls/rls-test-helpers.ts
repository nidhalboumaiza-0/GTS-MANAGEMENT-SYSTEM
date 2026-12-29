import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { assertNoDbError, makeTestEmail } from "../helpers/test-prefix";
import {
  createIsolatedCatalogFixture,
  type IsolatedCatalogFixture,
} from "./rls-catalog-fixture";

export { teardownRlsContext } from "./rls-teardown";

export function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    if (!process.env[match[1]]) {
      process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

export interface RlsStaffHandle {
  id: string;
  client: SupabaseClient<Database>;
}

export interface RlsTestContext {
  runId: number;
  tag: string;
  adminService: SupabaseClient<Database>;
  adminUser: RlsStaffHandle;
  emp1: RlsStaffHandle;
  emp2: RlsStaffHandle;
  disabledEmp: RlsStaffHandle;
  franceId: string;
  swissId: string;
  licenceId: string;
  masterId: string;
  catalog: IsolatedCatalogFixture;
  createdUserIds: string[];
  createdStudentIds: string[];
  createdStoragePaths: string[];
  createdCountryIds: string[];
  createdLevelIds: string[];
  createdDocTypeIds: string[];
  createdRequirementIds: string[];
  createdUniversityIds: string[];
  createdStudyFieldIds: string[];
  createdVisaTypeIds: string[];
  createdScholarshipIds: string[];
  createdEmailIds: string[];
  tempDocTypeId: string | null;
  tempRequirementId: string | null;
}

export function createAdminServiceClient(): SupabaseClient<Database> {
  if (!supabaseUrl || !publishableKey || !secretKey) {
    throw new Error("Missing Supabase env vars in .env.local for RLS tests.");
  }
  return createClient<Database>(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function createAnonClient(): SupabaseClient<Database> {
  return createClient<Database>(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function attachFileRecord(
  client: SupabaseClient<Database>,
  opts: { studentId: string; docId: string; uploadedBy: string; kind: "original" | "translation" },
) {
  const { error } = await client.from("document_files").insert({
    student_id: opts.studentId,
    student_document_id: opts.docId,
    kind: opts.kind,
    storage_path: `${opts.studentId}/${opts.docId}/${crypto.randomUUID()}.pdf`,
    mime_type: "application/pdf",
    size: 1024,
    uploaded_by: opts.uploadedBy,
  });
  assertNoDbError(`attachFileRecord(${opts.kind})`, error);
}

export async function validateDocsList(
  client: SupabaseClient<Database>,
  studentId: string,
  uploadedBy: string,
  docIds: string[],
) {
  for (const docId of docIds) {
    await attachFileRecord(client, { studentId, docId, uploadedBy, kind: "original" });
    assertNoDbError("validateDocsList(received)", (await client.from("student_documents").update({ status: "received" }).eq("id", docId)).error);
    assertNoDbError("validateDocsList(validated)", (await client.from("student_documents").update({ status: "validated" }).eq("id", docId)).error);
  }
}

async function createStaffUser(
  adminClient: SupabaseClient<Database>,
  opts: {
    email: string;
    password: string;
    fullName: string;
    role: "admin" | "employee";
    isActive: boolean;
    mustChangePassword?: boolean;
  },
): Promise<RlsStaffHandle> {
  const { data: userData, error: userErr } = await adminClient.auth.admin.createUser({
    email: opts.email,
    password: opts.password,
    email_confirm: true,
  });
  if (userErr || !userData.user) {
    throw new Error(`Failed creating auth user ${opts.email}: ${userErr?.message}`);
  }
  const userId = userData.user.id;
  const { error: profErr } = await adminClient.from("profiles").insert({
    id: userId,
    full_name: opts.fullName,
    role: opts.role,
    is_active: opts.isActive,
    must_change_password: opts.mustChangePassword ?? false,
  });
  if (profErr) {
    await adminClient.auth.admin.deleteUser(userId);
    throw new Error(`Failed creating profile ${opts.email}: ${profErr.message}`);
  }
  const client = createAnonClient();
  let signInErr: { message: string } | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await client.auth.signInWithPassword({ email: opts.email, password: opts.password });
    signInErr = res.error;
    if (!signInErr || !signInErr.message.toLowerCase().includes("rate limit") || attempt === 2) break;
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  if (signInErr) {
    await adminClient.auth.admin.deleteUser(userId);
    throw new Error(`Failed signing in ${opts.email}: ${signInErr.message}`);
  }
  return { id: userId, client };
}

export async function setupRlsContext(tag: string): Promise<RlsTestContext> {
  const runId = Date.now();
  const testPassword = `TestPass!${runId}`;
  const adminService = createAdminServiceClient();
  const createdUserIds: string[] = [];

  const staffSpecs = [
    { key: "admin", email: makeTestEmail(`rls-${tag}`, "admin", runId), fullName: `zz_test_admin_${runId}`, role: "admin" as const, isActive: true },
    { key: "emp1", email: makeTestEmail(`rls-${tag}`, "emp1", runId), fullName: `zz_test_emp1_${runId}`, role: "employee" as const, isActive: true, mustChangePassword: true },
    { key: "emp2", email: makeTestEmail(`rls-${tag}`, "emp2", runId), fullName: `zz_test_emp2_${runId}`, role: "employee" as const, isActive: true },
    { key: "disabled", email: makeTestEmail(`rls-${tag}`, "disabled", runId), fullName: `zz_test_disabled_${runId}`, role: "employee" as const, isActive: false },
  ];
  const handles: Record<string, RlsStaffHandle> = {};
  for (const spec of staffSpecs) {
    const handle = await createStaffUser(adminService, { ...spec, password: testPassword });
    handles[spec.key] = handle;
    createdUserIds.push(handle.id);
  }

  const catalog = await createIsolatedCatalogFixture(adminService, tag, runId);

  return {
    runId, tag, adminService,
    adminUser: handles.admin, emp1: handles.emp1, emp2: handles.emp2, disabledEmp: handles.disabled,
    franceId: catalog.c1Id, swissId: catalog.c2Id,
    licenceId: catalog.licId, masterId: catalog.masId,
    catalog,
    createdUserIds,
    createdStudentIds: [],
    createdStoragePaths: [],
    createdCountryIds: [...catalog.countryIds],
    createdLevelIds: [...catalog.levelIds],
    createdDocTypeIds: [...catalog.docTypeIds],
    createdRequirementIds: [...catalog.requirementIds],
    createdUniversityIds: [],
    createdStudyFieldIds: [],
    createdVisaTypeIds: [],
    createdScholarshipIds: [],
    createdEmailIds: [],
    tempDocTypeId: null,
    tempRequirementId: null,
  };
}
