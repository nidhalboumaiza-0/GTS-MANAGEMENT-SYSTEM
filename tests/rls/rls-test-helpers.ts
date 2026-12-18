import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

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

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

export interface RlsStaffHandle {
  id: string;
  client: SupabaseClient<Database>;
}

export interface RlsTestContext {
  runId: number;
  adminService: SupabaseClient<Database>;
  adminUser: RlsStaffHandle;
  emp1: RlsStaffHandle;
  emp2: RlsStaffHandle;
  disabledEmp: RlsStaffHandle;
  franceId: string;
  swissId: string;
  licenceId: string;
  masterId: string;
  createdUserIds: string[];
  createdStudentIds: string[];
  createdStoragePaths: string[];
  tempDocTypeId: string | null;
  tempRequirementId: string | null;
}

export function createAdminServiceClient(): SupabaseClient<Database> {
  if (!supabaseUrl || !publishableKey || !secretKey) {
    throw new Error(
      "Missing Supabase env vars in .env.local for RLS tests.",
    );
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
  opts: {
    studentId: string;
    docId: string;
    uploadedBy: string;
    kind: "original" | "translation";
  },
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
  if (error) {
    throw new Error(`Failed attaching ${opts.kind} file record: ${error.message}`);
  }
}

export async function validateDocsList(
  client: SupabaseClient<Database>,
  studentId: string,
  uploadedBy: string,
  docIds: string[],
) {
  for (const docId of docIds) {
    await attachFileRecord(client, {
      studentId,
      docId,
      uploadedBy,
      kind: "original",
    });
    await client
      .from("student_documents")
      .update({ status: "received" })
      .eq("id", docId);
    await client
      .from("student_documents")
      .update({ status: "validated" })
      .eq("id", docId);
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
  const { data: userData, error: userErr } =
    await adminClient.auth.admin.createUser({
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
    throw new Error(`Failed creating profile ${opts.email}: ${profErr.message}`);
  }

  const client = createAnonClient();
  let signInErr: { message: string } | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await client.auth.signInWithPassword({
      email: opts.email,
      password: opts.password,
    });
    signInErr = res.error;
    if (!signInErr) break;
    if (!signInErr.message.toLowerCase().includes("rate limit") || attempt === 2) {
      break;
    }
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
    { key: "admin", email: `rls-${tag}-admin-${runId}@example.com`, fullName: "Test Admin", role: "admin" as const, isActive: true },
    { key: "emp1", email: `rls-${tag}-emp1-${runId}@example.com`, fullName: "Test Employee 1", role: "employee" as const, isActive: true, mustChangePassword: true },
    { key: "emp2", email: `rls-${tag}-emp2-${runId}@example.com`, fullName: "Test Employee 2", role: "employee" as const, isActive: true },
    { key: "disabled", email: `rls-${tag}-disabled-${runId}@example.com`, fullName: "Test Disabled Employee", role: "employee" as const, isActive: false },
  ];
  const handles: Record<string, RlsStaffHandle> = {};
  for (const spec of staffSpecs) {
    const handle = await createStaffUser(adminService, { ...spec, password: testPassword });
    handles[spec.key] = handle;
    createdUserIds.push(handle.id);
  }

  const [{ data: countries }, { data: levels }] = await Promise.all([
    adminService.from("countries").select("id, code"),
    adminService.from("levels").select("id, code"),
  ]);

  return {
    runId, adminService,
    adminUser: handles.admin, emp1: handles.emp1, emp2: handles.emp2, disabledEmp: handles.disabled,
    franceId: countries?.find((c) => c.code === "fr")?.id ?? "",
    swissId: countries?.find((c) => c.code === "ch")?.id ?? "",
    licenceId: levels?.find((l) => l.code === "licence")?.id ?? "",
    masterId: levels?.find((l) => l.code === "master")?.id ?? "",
    createdUserIds, createdStudentIds: [], createdStoragePaths: [], tempDocTypeId: null, tempRequirementId: null,
  };
}

export async function teardownRlsContext(ctx: RlsTestContext | undefined) {
  if (!ctx) return;
  try {
    if (ctx.createdStoragePaths.length > 0) {
      await ctx.adminService.storage.from("student-files").remove(ctx.createdStoragePaths);
    }
    if (ctx.tempRequirementId) {
      await ctx.adminService.from("requirements").delete().eq("id", ctx.tempRequirementId);
    }
    if (ctx.createdStudentIds.length > 0) {
      await ctx.adminService.from("students").delete().in("id", ctx.createdStudentIds);
    }
    if (ctx.tempDocTypeId) {
      await ctx.adminService.from("document_types").delete().eq("id", ctx.tempDocTypeId);
    }
    for (const userId of ctx.createdUserIds) {
      await ctx.adminService.auth.admin.deleteUser(userId);
    }
  } catch (err) {
    console.error("Cleanup error:", err);
  }
}
