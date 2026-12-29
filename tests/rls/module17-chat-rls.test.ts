import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { assertNoDbError, makeTestEmail, makeTestTag } from "../helpers/test-prefix";
import { createServiceClient } from "../e2e/helpers/staff-audit-setup";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

async function signIn(email: string, password: string) {
  const sb = createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return sb;
}

describe("Module 17 RLS: owner-private chat_threads (even from admin) & server-only chat_messages writes", () => {
  const admin = createServiceClient();
  const runId = Date.now();
  const password = `Chat17!${crypto.randomBytes(6).toString("hex")}`;
  const emp1Email = makeTestEmail("chat17", "emp1", runId);
  const emp2Email = makeTestEmail("chat17", "emp2", runId);
  const admEmail = makeTestEmail("chat17", "adm", runId);
  const disEmail = makeTestEmail("chat17", "dis", runId);
  let emp1Id: string | null = null;
  let emp2Id: string | null = null;
  let admId: string | null = null;
  let disId: string | null = null;
  let threadId: string | null = null;

  beforeAll(async () => {
    const [u1, u2, ua, ud] = await Promise.all([
      admin.auth.admin.createUser({ email: emp1Email, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: emp2Email, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: admEmail, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: disEmail, password, email_confirm: true }),
    ]);
    emp1Id = u1.data.user!.id; emp2Id = u2.data.user!.id; admId = ua.data.user!.id; disId = ud.data.user!.id;
    await admin.from("profiles").insert([
      { id: emp1Id, full_name: makeTestTag("emp1_chat17", runId), role: "employee", is_active: true, must_change_password: false },
      { id: emp2Id, full_name: makeTestTag("emp2_chat17", runId), role: "employee", is_active: true, must_change_password: false },
      { id: admId, full_name: makeTestTag("adm_chat17", runId), role: "admin", is_active: true, must_change_password: false },
      { id: disId, full_name: makeTestTag("dis_chat17", runId), role: "employee", is_active: false, must_change_password: false },
    ]);
    const { data: th } = await admin.from("chat_threads").insert({ user_id: emp1Id, title: makeTestTag("thread_chat17", runId) }).select("id").single();
    threadId = th!.id;
    await admin.from("chat_messages").insert({ thread_id: threadId, role: "assistant", content: "Server answer" });
  });

  afterAll(async () => {
    if (threadId) assertNoDbError("chat17.thread", (await admin.from("chat_threads").delete().eq("id", threadId)).error);
    const ids = [emp1Id, emp2Id, admId, disId].filter((v): v is string => Boolean(v));
    if (ids.length) assertNoDbError("chat17.profs", (await admin.from("profiles").delete().in("id", ids)).error);
    for (const id of ids) assertNoDbError("chat17.auth", (await admin.auth.admin.deleteUser(id)).error);
  });

  it("blocks other employee, admin, disabled, and anon from reading; blocks ALL client inserts on chat_messages", async () => {
    const [emp1, emp2, adm, dis] = await Promise.all([signIn(emp1Email, password), signIn(emp2Email, password), signIn(admEmail, password), signIn(disEmail, password)]);
    const anon = createClient<Database>(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

    expect((await emp1.from("chat_threads").select("id").eq("id", threadId!)).data).toHaveLength(1);
    expect((await emp1.from("chat_messages").select("id").eq("thread_id", threadId!)).data).toHaveLength(1);

    // Owner-private even from admin!
    expect((await emp2.from("chat_threads").select("id").eq("id", threadId!)).data).toHaveLength(0);
    expect((await adm.from("chat_threads").select("id").eq("id", threadId!)).data).toHaveLength(0);
    expect((await dis.from("chat_threads").select("id").eq("id", threadId!)).data).toHaveLength(0);
    expect((await anon.from("chat_threads").select("id").eq("id", threadId!)).data ?? []).toHaveLength(0);

    expect((await emp2.from("chat_messages").select("id").eq("thread_id", threadId!)).data).toHaveLength(0);
    expect((await adm.from("chat_messages").select("id").eq("thread_id", threadId!)).data).toHaveLength(0);

    // Even the owner CANNOT forge a chat_messages row directly from the browser!
    const forged = await emp1.from("chat_messages").insert({ thread_id: threadId!, role: "assistant", content: "Forged role" });
    expect(forged.error).not.toBeNull();
    const forgedUser = await emp1.from("chat_messages").insert({ thread_id: threadId!, role: "user", content: "Forged direct" });
    expect(forgedUser.error).not.toBeNull();
  });
});
