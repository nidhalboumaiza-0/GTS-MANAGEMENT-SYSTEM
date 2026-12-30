import fs from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { assertNoDbError } from "../helpers/test-prefix";

function loadEnvLocal() {
  const out: Record<string, string> = {};
  if (!fs.existsSync(".env.local")) return out;
  for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
  return out;
}

const fileEnv = loadEnvLocal();
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || fileEnv.NEXT_PUBLIC_SUPABASE_URL || "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || fileEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY || fileEnv.SUPABASE_SECRET_KEY || "";

async function signInAs(email: string, password: string): Promise<SupabaseClient<Database>> {
  const client = createClient<Database>(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const res = await client.auth.signInWithPassword({ email, password });
  if (res.error) throw new Error(`signInAs(${email}): ${res.error.message}`);
  return client;
}

describe("SaaS multi-tenant isolation & read-only Super Admin", () => {
  const runId = Date.now();
  const adminService = createClient<Database>(SUPABASE_URL, SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const createdUserIds: string[] = [];
  const createdAgencyIds: string[] = [];
  const createdStudentIds: string[] = [];

  let agencyAId = "";
  let agencyBId = "";
  let dirAClient: SupabaseClient<Database>;
  let dirBClient: SupabaseClient<Database>;
  let superClient: SupabaseClient<Database>;
  let stuAId = "";
  let stuBId = "";
  let superUserId = "";

  beforeAll(async () => {
    const [frRes, licRes] = await Promise.all([
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "licence").single(),
    ]);
    assertNoDbError("fr", frRes.error);
    assertNoDbError("lic", licRes.error);

    // Create Agency A and Agency B
    const agA = await adminService
      .from("agencies")
      .insert({ slug: `zz-a-${runId}`, name: `zz_AgencyA_${runId}`, saas_name: "Alpha SaaS", primary_color: "#047857", onboarding_completed: true })
      .select("id")
      .single();
    const agB = await adminService
      .from("agencies")
      .insert({ slug: `zz-b-${runId}`, name: `zz_AgencyB_${runId}`, saas_name: "Beta SaaS", primary_color: "#9f1239", onboarding_completed: true })
      .select("id")
      .single();
    assertNoDbError("agA", agA.error);
    assertNoDbError("agB", agB.error);
    agencyAId = agA.data!.id;
    agencyBId = agB.data!.id;
    createdAgencyIds.push(agencyAId, agencyBId);

    assertNoDbError("provision A", (await adminService.rpc("provision_new_agency_defaults", { p_agency_id: agencyAId })).error);
    assertNoDbError("provision B", (await adminService.rpc("provision_new_agency_defaults", { p_agency_id: agencyBId })).error);

    const pw = `Saas!${runId}Safe99`;
    const emailA = `zz_saas_dir_a_${runId}@example.com`;
    const emailB = `zz_saas_dir_b_${runId}@example.com`;
    const emailS = `zz_saas_super_${runId}@example.com`;

    const [uA, uB, uS] = await Promise.all([
      adminService.auth.admin.createUser({ email: emailA, password: pw, email_confirm: true }),
      adminService.auth.admin.createUser({ email: emailB, password: pw, email_confirm: true }),
      adminService.auth.admin.createUser({ email: emailS, password: pw, email_confirm: true }),
    ]);
    if (!uA.data.user || !uB.data.user || !uS.data.user) throw new Error("Failed creating auth users");
    superUserId = uS.data.user.id;
    createdUserIds.push(uA.data.user.id, uB.data.user.id, superUserId);

    assertNoDbError("prof A", (await adminService.from("profiles").insert({ id: uA.data.user.id, agency_id: agencyAId, full_name: "Dir A", role: "admin", is_active: true, must_change_password: false })).error);
    assertNoDbError("prof B", (await adminService.from("profiles").insert({ id: uB.data.user.id, agency_id: agencyBId, full_name: "Dir B", role: "admin", is_active: true, must_change_password: false })).error);
    assertNoDbError("super", (await adminService.from("super_admins").insert({ user_id: superUserId, email: emailS })).error);

    const [sA, sB] = await Promise.all([
      adminService.from("students").insert({ agency_id: agencyAId, first_name: `zz_StuA_${runId}`, last_name: "Alpha", country_id: frRes.data!.id, level_id: licRes.data!.id, assigned_to: uA.data.user.id, created_by: uA.data.user.id }).select("id").single(),
      adminService.from("students").insert({ agency_id: agencyBId, first_name: `zz_StuB_${runId}`, last_name: "Beta", country_id: frRes.data!.id, level_id: licRes.data!.id, assigned_to: uB.data.user.id, created_by: uB.data.user.id }).select("id").single(),
    ]);
    assertNoDbError("stuA", sA.error);
    assertNoDbError("stuB", sB.error);
    stuAId = sA.data!.id;
    stuBId = sB.data!.id;
    createdStudentIds.push(stuAId, stuBId);

    [dirAClient, dirBClient, superClient] = await Promise.all([
      signInAs(emailA, pw),
      signInAs(emailB, pw),
      signInAs(emailS, pw),
    ]);
  }, 60_000);

  afterAll(async () => {
    for (const sid of createdStudentIds) await adminService.from("students").delete().eq("id", sid);
    for (const uid of createdUserIds) await adminService.auth.admin.deleteUser(uid);
    for (const aid of createdAgencyIds) await adminService.from("agencies").delete().eq("id", aid);
  }, 60_000);

  it("isolates Agency A and Agency B students, settings, and agencies completely", async () => {
    const aSees = await dirAClient.from("students").select("id");
    assertNoDbError("dirA students", aSees.error);
    const aIds = (aSees.data ?? []).map((r) => r.id);
    expect(aIds).toContain(stuAId);
    expect(aIds).not.toContain(stuBId);

    const bSees = await dirBClient.from("students").select("id");
    assertNoDbError("dirB students", bSees.error);
    const bIds = (bSees.data ?? []).map((r) => r.id);
    expect(bIds).toContain(stuBId);
    expect(bIds).not.toContain(stuAId);

    // Agency A cannot update Agency B branding
    await dirAClient.from("agencies").update({ name: "Hacked" }).eq("id", agencyBId);
    const checkB = await adminService.from("agencies").select("name").eq("id", agencyBId).single();
    expect(checkB.data?.name).toBe(`zz_AgencyB_${runId}`);

    // Agency A can customize its own settings without touching Agency B
    assertNoDbError("dirA setting", (await dirAClient.from("app_settings").upsert({ agency_id: agencyAId, key: "student_portal_enabled", value: true }, { onConflict: "agency_id,key" })).error);
    const bPortal = await adminService.from("app_settings").select("value").eq("agency_id", agencyBId).eq("key", "student_portal_enabled").single();
    expect(bPortal.data?.value).toBe(false);
  }, 30_000);

  it("keeps Super Admin strictly read-only across all agencies & enforces mutual exclusion", async () => {
    // Can read both agencies and both students
    const saAg = await superClient.from("agencies").select("id").in("id", [agencyAId, agencyBId]);
    assertNoDbError("super agencies", saAg.error);
    expect(saAg.data?.length).toBe(2);

    const saStu = await superClient.from("students").select("id").in("id", [stuAId, stuBId]);
    assertNoDbError("super students", saStu.error);
    expect(saStu.data?.length).toBe(2);

    // CANNOT update agency or student
    await superClient.from("agencies").update({ name: "SuperHack" }).eq("id", agencyAId);
    const checkA = await adminService.from("agencies").select("name").eq("id", agencyAId).single();
    expect(checkA.data?.name).toBe(`zz_AgencyA_${runId}`);

    await superClient.from("students").update({ first_name: "SuperHack" }).eq("id", stuAId);
    const checkStuA = await adminService.from("students").select("first_name").eq("id", stuAId).single();
    expect(checkStuA.data?.first_name).toBe(`zz_StuA_${runId}`);

    const delRes = await superClient.from("students").delete().eq("id", stuAId);
    const stillExists = await adminService.from("students").select("id").eq("id", stuAId).maybeSingle();
    expect(stillExists.data?.id).toBe(stuAId);
    expect(delRes.error || stillExists.data?.id === stuAId).toBeTruthy();

    // Mutual exclusion: super_admin CANNOT be inserted into profiles
    const crossProf = await adminService.from("profiles").insert({ id: superUserId, agency_id: agencyAId, full_name: "Nope", role: "employee", is_active: true, must_change_password: false });
    expect(crossProf.error).not.toBeNull();
  }, 30_000);
});
