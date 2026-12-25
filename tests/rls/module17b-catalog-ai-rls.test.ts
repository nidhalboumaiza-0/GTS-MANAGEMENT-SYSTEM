import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

async function signIn(email: string, password: string) {
  const sb = createClient<Database>(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return sb;
}

describe("Module 17B RLS: university_translations & dismissed_university_domains", () => {
  const adminSb = createServiceClient();
  const run = Date.now();
  const pwd = `Rls17b!${crypto.randomBytes(6).toString("hex")}`;
  const staffEmail = `rls-17b-staff-${run}@example.com`;
  const disEmail = `rls-17b-dis-${run}@example.com`;
  const dom = `rls-17b-${run}.edu.invalid`;
  const createdUsers: string[] = [];
  let staffId = "";
  let insertedTransId: string | null = null;
  let uniId = "";

  beforeAll(async () => {
    const sUser = await adminSb.auth.admin.createUser({ email: staffEmail, password: pwd, email_confirm: true });
    const dUser = await adminSb.auth.admin.createUser({ email: disEmail, password: pwd, email_confirm: true });
    staffId = sUser.data.user!.id;
    const disId = dUser.data.user!.id;
    createdUsers.push(staffId, disId);
    await adminSb.from("profiles").insert([
      { id: staffId, full_name: "RLS17B Staff", role: "employee", is_active: true, must_change_password: false },
      { id: disId, full_name: "RLS17B Disabled", role: "employee", is_active: false, must_change_password: false },
    ]);
    const { data: uni } = await adminSb.from("universities").select("id").limit(1).single();
    uniId = uni!.id;
  });

  afterAll(async () => {
    if (insertedTransId) await adminSb.from("university_translations").delete().eq("id", insertedTransId);
    await adminSb.from("dismissed_university_domains").delete().eq("domain", dom);
    for (const id of createdUsers) {
      await adminSb.from("profiles").delete().eq("id", id);
      await adminSb.auth.admin.deleteUser(id);
    }
  });

  it("allows active staff to read/write translations & dismissed domains, blocks disabled and anon", async () => {
    const staff = await signIn(staffEmail, pwd);
    const disabled = await signIn(disEmail, pwd);
    const anon = createClient<Database>(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const insOk = await staff.from("university_translations").upsert(
      { university_id: uniId, locale: "fr", source_hash: "abc123", how_to_apply: "Test" },
      { onConflict: "university_id,locale" },
    ).select("id").single();
    expect(insOk.error).toBeNull();
    insertedTransId = insOk.data!.id;

    const disRead = await disabled.from("university_translations").select("id").eq("university_id", uniId);
    expect(disRead.data ?? []).toHaveLength(0);
    const disWrite = await disabled.from("university_translations").insert({
      university_id: uniId, locale: "ar", source_hash: "xyz", how_to_apply: "No",
    });
    expect(disWrite.error).not.toBeNull();
    const anonRead = await anon.from("university_translations").select("id").eq("university_id", uniId);
    expect(anonRead.data ?? []).toHaveLength(0);

    const domOk = await staff.from("dismissed_university_domains").insert({ domain: dom, dismissed_by: staffId });
    expect(domOk.error).toBeNull();
    const disDom = await disabled.from("dismissed_university_domains").insert({ domain: `${dom}-2` });
    expect(disDom.error).not.toBeNull();
    const anonDom = await anon.from("dismissed_university_domains").select("domain").eq("domain", dom);
    expect(anonDom.data ?? []).toHaveLength(0);
  });
});
