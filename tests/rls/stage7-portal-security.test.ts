import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import {
  portalApplicationsResponseSchema,
  portalDocumentsResponseSchema,
  portalHomeResponseSchema,
  portalProfileResponseSchema,
  portalSessionResponseSchema,
  portalVisaResponseSchema,
} from "@/features/student-portal/schemas";
import { assertNoDbError, makeTestEmail } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

const URL_ENV = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUB_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

let ctx: RlsTestContext;
let stuAId = "";
let stuBId = "";
let stuADisabledId = "";
let userAId = "";
let userBId = "";
let userDisabledId = "";
let clientA: SupabaseClient<Database>;
let clientB: SupabaseClient<Database>;
let clientDisabled: SupabaseClient<Database>;
let origPortalEnabled: unknown;

async function makeStudentAuth(tag: string, studentId: string, mustChange = false, active = true) {
  const email = makeTestEmail("stage7", tag, ctx.runId);
  const password = `Stu!${ctx.runId}SafeA9`;
  const created = await ctx.adminService.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw created.error;
  const uid = created.data.user.id;
  const ins = await ctx.adminService.from("student_accounts").insert({
    user_id: uid,
    student_id: studentId,
    is_active: active,
    must_change_password: mustChange,
    created_by: ctx.emp1.id,
  });
  assertNoDbError(`insert student_accounts ${tag}`, ins.error);
  const client = createClient<Database>(URL_ENV, PUB_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { uid, client, email, password };
}

describe("Stage 7: Student space zero-trust publishable-key security suite", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("stage7");
    const prev = await ctx.adminService.from("app_settings").select("value").eq("key", "student_portal_enabled").maybeSingle();
    origPortalEnabled = prev.data?.value ?? false;
    await ctx.adminService.from("app_settings").update({ value: true }).eq("key", "student_portal_enabled");

    const sRes = await ctx.adminService
      .from("students")
      .insert([
        { first_name: `zz_s7_a_${ctx.runId}`, last_name: "Alpha", passport_number: "TN9876543", country_id: ctx.franceId, level_id: ctx.licenceId, assigned_to: ctx.emp1.id, created_by: ctx.emp1.id },
        { first_name: `zz_s7_b_${ctx.runId}`, last_name: "Beta", passport_number: "TN1112223", country_id: ctx.franceId, level_id: ctx.licenceId, assigned_to: ctx.emp2.id, created_by: ctx.emp2.id },
        { first_name: `zz_s7_d_${ctx.runId}`, last_name: "Disabled", country_id: ctx.franceId, level_id: ctx.licenceId, assigned_to: ctx.emp1.id, created_by: ctx.emp1.id },
      ])
      .select("id");
    assertNoDbError("seed s7 students", sRes.error);
    stuAId = sRes.data![0].id;
    stuBId = sRes.data![1].id;
    stuADisabledId = sRes.data![2].id;
    ctx.createdStudentIds.push(stuAId, stuBId, stuADisabledId);

    const a = await makeStudentAuth("a", stuAId, false, true);
    const b = await makeStudentAuth("b", stuBId, false, true);
    const d = await makeStudentAuth("disabled", stuADisabledId, false, false);
    userAId = a.uid; clientA = a.client;
    userBId = b.uid; clientB = b.client;
    userDisabledId = d.uid; clientDisabled = d.client;
  }, 60_000);

  afterAll(async () => {
    await ctx.adminService.from("app_settings").update({ value: origPortalEnabled as never }).eq("key", "student_portal_enabled");
    await ctx.adminService.from("auth_rate_limits").delete().like("key_hash", "%");
    for (const uid of [userAId, userBId, userDisabledId]) {
      if (uid) await ctx.adminService.auth.admin.deleteUser(uid);
    }
    await teardownRlsContext(ctx);
  }, 60_000);

  it("auto-lists EVERY public table and confirms Student A sees 0 rows on ALL of them", async () => {
    const tablesRes = await ctx.adminService.rpc("_list_public_tables");
    assertNoDbError("list public tables", tablesRes.error);
    const tables = tablesRes.data ?? [];
    expect(tables.length).toBeGreaterThan(45);

    const leaked: string[] = [];
    for (const tbl of tables) {
      const res = await (clientA as unknown as SupabaseClient).from(tbl).select("*").limit(1);
      if ((res.data ?? []).length > 0) leaked.push(`${tbl}: ${(res.data ?? []).length} row(s)`);
    }
    expect(leaked).toEqual([]);
  });

  it("forbids a user from being both staff and student (bidirectional trigger, even via service_role)", async () => {
    const staffAsStudent = await ctx.adminService.from("student_accounts").insert({
      user_id: ctx.emp1.id, student_id: stuAId, is_active: true, must_change_password: false,
    });
    expect(staffAsStudent.error).toBeTruthy();

    const studentAsStaff = await ctx.adminService.from("profiles").insert({
      id: userAId, full_name: "Fake Staff", role: "admin", is_active: true, must_change_password: false,
    });
    expect(studentAsStaff.error).toBeTruthy();
  });

  it("blocks Student A from internal/staff RPCs and Storage buckets", async () => {
    expect((await clientA.rpc("is_admin")).data).toBe(false);
    expect((await clientA.rpc("is_active_staff")).data).toBe(false);
    expect((await clientA.rpc("recompute_student_status", { target_student_id: stuAId })).error).toBeTruthy();
    expect((await clientA.rpc("recompute_student_file_status", { target_student_file_id: stuAId } as never)).error).toBeTruthy();
    expect((await clientA.rpc("portal_get_file_access", { p_user_id: userAId, p_file_id: stuAId })).error).toBeTruthy();
    expect((await clientA.storage.from("student-files").list(stuBId)).data ?? []).toHaveLength(0);
    expect((await clientA.storage.from("student-files").upload(`${stuAId}/hack/test.txt`, new Blob(["x"]))).error).toBeTruthy();
  });

  it("validates EVERY portal_* RPC response against strict allowlist schemas and masks passport", async () => {
    const s = await clientA.rpc("portal_get_session");
    assertNoDbError("portal_get_session", s.error);
    expect(portalSessionResponseSchema.safeParse(s.data).success).toBe(true);

    const h = await clientA.rpc("portal_get_home");
    assertNoDbError("portal_get_home", h.error);
    expect(portalHomeResponseSchema.safeParse(h.data).success).toBe(true);

    const d = await clientA.rpc("portal_get_documents");
    assertNoDbError("portal_get_documents", d.error);
    expect(portalDocumentsResponseSchema.safeParse(d.data).success).toBe(true);

    const a = await clientA.rpc("portal_get_applications");
    assertNoDbError("portal_get_applications", a.error);
    expect(portalApplicationsResponseSchema.safeParse(a.data).success).toBe(true);

    const v = await clientA.rpc("portal_get_visa");
    assertNoDbError("portal_get_visa", v.error);
    expect(portalVisaResponseSchema.safeParse(v.data).success).toBe(true);

    const p = await clientA.rpc("portal_get_profile");
    assertNoDbError("portal_get_profile", p.error);
    const parsedProf = portalProfileResponseSchema.parse(p.data);
    expect(parsedProf.passportLast3).toBe("543");
    expect(JSON.stringify(p.data)).not.toContain("TN9876543");
  });

  it("blocks disabled student, archived student, must_change_password student, and portal_enabled=false", async () => {
    expect((await clientDisabled.rpc("portal_get_home")).error).toBeTruthy();

    await ctx.adminService.from("student_accounts").update({ must_change_password: true }).eq("user_id", userBId);
    expect((await clientB.rpc("portal_get_home")).error).toBeTruthy();
    await ctx.adminService.from("student_accounts").update({ must_change_password: false }).eq("user_id", userBId);

    await ctx.adminService.from("students").update({ status: "archived" }).eq("id", stuBId);
    expect((await clientB.rpc("portal_get_home")).error).toBeTruthy();
    await ctx.adminService.from("students").update({ status: "open" }).eq("id", stuBId);

    await ctx.adminService.from("app_settings").update({ value: false }).eq("key", "student_portal_enabled");
    expect((await clientA.rpc("portal_get_home")).error).toBeTruthy();
    await ctx.adminService.from("app_settings").update({ value: true }).eq("key", "student_portal_enabled");
  });

  it("enforces DB-backed hashed login rate limiter across attempts", async () => {
    const keyHash = "a".repeat(64);
    await ctx.adminService.rpc("reset_login_attempts", { p_key_hash: keyHash });
    for (let i = 1; i <= 4; i += 1) {
      const r = await ctx.adminService.rpc("check_and_record_login_attempt", { p_key_hash: keyHash, p_max_attempts: 5, p_window_seconds: 900, p_lock_seconds: 900 });
      expect((r.data as { allowed: boolean }).allowed).toBe(true);
    }
    const fifth = await ctx.adminService.rpc("check_and_record_login_attempt", { p_key_hash: keyHash, p_max_attempts: 5, p_window_seconds: 900, p_lock_seconds: 900 });
    expect((fifth.data as { allowed: boolean }).allowed).toBe(false);
    await ctx.adminService.rpc("reset_login_attempts", { p_key_hash: keyHash });
  });
});
