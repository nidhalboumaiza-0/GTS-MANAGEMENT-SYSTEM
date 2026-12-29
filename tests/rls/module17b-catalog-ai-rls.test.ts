import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { assertNoDbError, makeTestEmail, makeTestTag } from "../helpers/test-prefix";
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
  const staffEmail = makeTestEmail("rls17b", "staff", run);
  const disEmail = makeTestEmail("rls17b", "dis", run);
  const dom = `${makeTestTag("dom_17b", run)}.edu.invalid`;
  const createdUsers: string[] = [];
  let staffId = "";
  let countryId = "";
  let uniId = "";

  beforeAll(async () => {
    const cCode = makeTestTag("cnt_17b", run);
    const { data: cnt, error: cErr } = await adminSb
      .from("countries")
      .insert({ code: cCode, name_fr: cCode, name_en: cCode, name_ar: cCode, is_active: true })
      .select("id")
      .single();
    assertNoDbError("17b.country", cErr);
    countryId = cnt!.id;

    const { data: uni, error: uErr } = await adminSb
      .from("universities")
      .insert({ name: makeTestTag("uni_17b", run), country_id: countryId, is_active: true })
      .select("id")
      .single();
    assertNoDbError("17b.uni", uErr);
    uniId = uni!.id;

    const sUser = await adminSb.auth.admin.createUser({ email: staffEmail, password: pwd, email_confirm: true });
    const dUser = await adminSb.auth.admin.createUser({ email: disEmail, password: pwd, email_confirm: true });
    staffId = sUser.data.user!.id;
    const disId = dUser.data.user!.id;
    createdUsers.push(staffId, disId);
    await adminSb.from("profiles").insert([
      { id: staffId, full_name: makeTestTag("staff_17b", run), role: "employee", is_active: true, must_change_password: false },
      { id: disId, full_name: makeTestTag("dis_17b", run), role: "employee", is_active: false, must_change_password: false },
    ]);
  });

  afterAll(async () => {
    if (uniId) {
      assertNoDbError("17b.trans", (await adminSb.from("university_translations").delete().eq("university_id", uniId)).error);
      assertNoDbError("17b.uniDel", (await adminSb.from("universities").delete().eq("id", uniId)).error);
    }
    if (countryId) assertNoDbError("17b.cntDel", (await adminSb.from("countries").delete().eq("id", countryId)).error);
    assertNoDbError("17b.domDel", (await adminSb.from("dismissed_university_domains").delete().eq("domain", dom)).error);
    for (const id of createdUsers) {
      assertNoDbError("17b.profDel", (await adminSb.from("profiles").delete().eq("id", id)).error);
      assertNoDbError("17b.authDel", (await adminSb.auth.admin.deleteUser(id)).error);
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
