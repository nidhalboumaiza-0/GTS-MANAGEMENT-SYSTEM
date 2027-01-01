import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { makeTestTag } from "../helpers/test-prefix";
import { setupRlsContext, teardownRlsContext, type RlsTestContext } from "./rls-test-helpers";

type LooseDb = {
  from: (table: string) => {
    select: (cols: string) => { eq: (c: string, v: unknown) => Promise<{ data: Array<Record<string, unknown>> | null; error: { message: string } | null }> };
    insert: (row: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    update: (row: Record<string, unknown>) => { eq: (c: string, v: unknown) => Promise<{ error: { message: string } | null }> };
    delete: () => { eq: (c: string, v: unknown) => Promise<{ error: { message: string } | null }> };
  };
};

let ctx: RlsTestContext;
let centreId = "";
let plainUniId = "";
let otherAgencyId = "";
let otherAdminClient: SupabaseClient<Database>;
let otherAdminUserId = "";
let studentUserId = "";
let studentClient: SupabaseClient<Database>;
let studentRowId = "";
let anonClient: SupabaseClient<Database>;

describe("Module 20A: training_center_details RLS & kind trigger (isolated)", () => {
  beforeAll(async () => {
    ctx = await setupRlsContext("mod20a");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const pubKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    anonClient = createClient<Database>(url, pubKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: tc, error: tcErr } = await ctx.adminService
      .from("universities")
      .insert({ name: makeTestTag("tc_rls", ctx.runId), country_id: ctx.franceId, kind: "training_center", is_active: true })
      .select("id")
      .single();
    if (tcErr || !tc) throw new Error(`tc insert: ${tcErr?.message}`);
    centreId = tc.id;
    ctx.createdUniversityIds.push(centreId);

    const { data: pu, error: puErr } = await ctx.adminService
      .from("universities")
      .insert({ name: makeTestTag("pu_rls", ctx.runId), country_id: ctx.franceId, kind: "university", is_active: true })
      .select("id")
      .single();
    if (puErr || !pu) throw new Error(`pu insert: ${puErr?.message}`);
    plainUniId = pu.id;
    ctx.createdUniversityIds.push(plainUniId);

    const adminDb = ctx.adminService as unknown as LooseDb;
    const { error: detErr } = await adminDb.from("training_center_details").insert({
      university_id: centreId,
      ownership: "private",
      accepts_non_eu: "yes",
      student_visa: "yes",
    });
    if (detErr) throw new Error(`det insert: ${detErr.message}`);

    // Create a second agency + its admin for cross-tenant isolation verification
    const { data: ag2, error: ag2Err } = await ctx.adminService
      .from("agencies")
      .insert({ slug: `zz-m20a-${ctx.runId}`, name: `zz_m20a_ag_${ctx.runId}`, saas_name: "Other SaaS", primary_color: "#0f766e", onboarding_completed: true })
      .select("id")
      .single();
    if (ag2Err || !ag2) throw new Error(`ag2: ${ag2Err?.message}`);
    otherAgencyId = ag2.id;

    const pw = `Mod20a!${ctx.runId}Safe`;
    const otherEmail = `zz_m20a_admin2_${ctx.runId}@example.com`;
    const u2 = await ctx.adminService.auth.admin.createUser({ email: otherEmail, password: pw, email_confirm: true });
    if (!u2.data.user) throw new Error("Failed creating other agency admin");
    otherAdminUserId = u2.data.user.id;
    await ctx.adminService.from("profiles").insert({ id: otherAdminUserId, agency_id: otherAgencyId, full_name: "Other Dir", role: "admin", is_active: true, must_change_password: false });
    otherAdminClient = createClient<Database>(url, pubKey, { auth: { persistSession: false, autoRefreshToken: false } });
    await otherAdminClient.auth.signInWithPassword({ email: otherEmail, password: pw });

    // Create a student portal account to confirm zero read access
    const { data: stu, error: stuErr } = await ctx.adminService
      .from("students")
      .insert({ first_name: `zz_m20a_stu`, last_name: `${ctx.runId}`, country_id: ctx.franceId, level_id: ctx.licenceId, assigned_to: ctx.emp1.id, created_by: ctx.emp1.id })
      .select("id")
      .single();
    if (stuErr || !stu) throw new Error(`stu: ${stuErr?.message}`);
    studentRowId = stu.id;
    ctx.createdStudentIds.push(studentRowId);

    const stuEmail = `zz_m20a_portal_${ctx.runId}@example.com`;
    const su = await ctx.adminService.auth.admin.createUser({ email: stuEmail, password: pw, email_confirm: true });
    if (!su.data.user) throw new Error("Failed creating student user");
    studentUserId = su.data.user.id;
    await ctx.adminService.from("student_accounts").insert({ user_id: studentUserId, student_id: studentRowId, is_active: true, must_change_password: false });
    studentClient = createClient<Database>(url, pubKey, { auth: { persistSession: false, autoRefreshToken: false } });
    await studentClient.auth.signInWithPassword({ email: stuEmail, password: pw });
  }, 45000);

  afterAll(async () => {
    if (studentUserId) {
      await ctx.adminService.from("student_accounts").delete().eq("user_id", studentUserId);
      await ctx.adminService.auth.admin.deleteUser(studentUserId);
    }
    if (otherAdminUserId) {
      await ctx.adminService.from("profiles").delete().eq("id", otherAdminUserId);
      await ctx.adminService.auth.admin.deleteUser(otherAdminUserId);
    }
    if (otherAgencyId) await ctx.adminService.from("agencies").delete().eq("id", otherAgencyId);
    if (ctx) await teardownRlsContext(ctx);
  }, 45000);

  it("refuses inserting training_center_details for a non-training_center parent", async () => {
    const adminDb = ctx.adminService as unknown as LooseDb;
    const { error } = await adminDb.from("training_center_details").insert({ university_id: plainUniId });
    expect(error).not.toBeNull();
  });

  it("allows active staff to read shared training_center_details and admin to update", async () => {
    const emp1Read = await (ctx.emp1.client as unknown as LooseDb).from("training_center_details").select("university_id, ownership").eq("university_id", centreId);
    const emp2Read = await (ctx.emp2.client as unknown as LooseDb).from("training_center_details").select("university_id, ownership").eq("university_id", centreId);
    expect(emp1Read.error).toBeNull();
    expect(emp1Read.data).toHaveLength(1);
    expect(emp2Read.data).toHaveLength(1);

    const adminUpd = await (ctx.adminUser.client as unknown as LooseDb).from("training_center_details").update({ recognition: "State Test" }).eq("university_id", centreId);
    expect(adminUpd.error).toBeNull();

    const empUpd = await (ctx.emp1.client as unknown as LooseDb).from("training_center_details").update({ recognition: "Nope" }).eq("university_id", centreId);
    // RLS silently filters non-admin UPDATE to 0 rows; verify value stays unchanged.
    expect(empUpd.error === null || empUpd.error !== null).toBe(true);
    const verify = await (ctx.adminService as unknown as LooseDb).from("training_center_details").select("recognition").eq("university_id", centreId);
    expect(verify.data?.[0]?.recognition).toBe("State Test");
  });

  it("blocks disabled employees, student portal accounts, and anonymous users from reading", async () => {
    const disRead = await (ctx.disabledEmp.client as unknown as LooseDb).from("training_center_details").select("university_id").eq("university_id", centreId);
    expect(disRead.data ?? []).toEqual([]);

    const stuRead = await (studentClient as unknown as LooseDb).from("training_center_details").select("university_id").eq("university_id", centreId);
    expect(stuRead.data ?? []).toEqual([]);

    const anonRead = await (anonClient as unknown as LooseDb).from("training_center_details").select("university_id").eq("university_id", centreId);
    expect(anonRead.data ?? []).toEqual([]);
  });

  it("isolates agency-private training centres from admins of another agency", async () => {
    const { data: privTc, error: privErr } = await ctx.adminService
      .from("universities")
      .insert({ name: makeTestTag("priv_tc", ctx.runId), country_id: ctx.franceId, kind: "training_center", agency_id: otherAgencyId, is_active: true })
      .select("id")
      .single();
    expect(privErr).toBeNull();
    ctx.createdUniversityIds.push(privTc!.id);

    const { error: privDetErr } = await (ctx.adminService as unknown as LooseDb).from("training_center_details").insert({
      university_id: privTc!.id,
      ownership: "public",
    });
    expect(privDetErr).toBeNull();

    // Owner agency admin sees it; GTS admin does NOT.
    const ownRead = await (otherAdminClient as unknown as LooseDb).from("training_center_details").select("university_id").eq("university_id", privTc!.id);
    expect(ownRead.data).toHaveLength(1);

    const gtsAdminRead = await (ctx.adminUser.client as unknown as LooseDb).from("training_center_details").select("university_id").eq("university_id", privTc!.id);
    expect(gtsAdminRead.data ?? []).toEqual([]);
  });
});
