import fs from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeTestTag } from "../helpers/test-prefix";

function loadLocalEnv(): Record<string, string> {
  const raw = fs.readFileSync(".env.local", "utf8");
  return Object.fromEntries(raw.split(/\r?\n/).filter((l) => l && !l.startsWith("#") && l.includes("=")).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i), l.slice(i + 1).replace(/^['"]|['"]$/g, "")];
  }));
}

type LooseDb = {
  from: (t: string) => {
    select: (c: string) => {
      eq: (k: string, v: unknown) => Promise<{ data: Array<Record<string, unknown>> | null; error: { message: string } | null }> & {
        maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
        eq: (k2: string, v2: unknown) => {
          maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
          single: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
        };
      };
    };
    insert: (v: Record<string, unknown> | Array<Record<string, unknown>>) => Promise<{ error: { message: string } | null }> & {
      select: (c: string) => { single: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }> };
    };
    update: (v: Record<string, unknown>) => { eq: (k: string, v: unknown) => Promise<{ error: { message: string } | null }> };
    delete: () => { eq: (k: string, v: unknown) => Promise<{ error: { message: string } | null }> };
  };
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
};

describe("Module 20C: study_path DB invariant, effective_requirements union, file safety & agency RLS", () => {
  const runId = Date.now();
  const tag = makeTestTag("m20c", runId);
  const pw = `Rls!${runId}Pass9`;
  let svc: SupabaseClient;
  let svcL: LooseDb;
  let agencyA = "";
  let agencyB = "";
  let empAId = "";
  let empBId = "";
  let empA: LooseDb;
  let empB: LooseDb;
  let countryId = "";
  let licenceId = "";
  let proId = "";
  let docBaseId = "";
  let docUnivOnlyId = "";
  let docProOnlyId = "";
  let docSharedId = "";
  let createdStudentId = "";

  async function makeAgencyUser(agencyId: string, label: string, url: string, pubKey: string) {
    const email = `e2e-m20c-${label}-${Date.now()}@example.com`;
    const { data, error } = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true });
    if (error || !data.user) throw new Error(`Failed creating ${label}: ${error?.message}`);
    const uid = data.user.id;
    await svc.from("profiles").insert({ id: uid, agency_id: agencyId, full_name: `${tag} ${label}`, role: "employee", is_active: true, must_change_password: false });
    const client = createClient(url, pubKey, { auth: { persistSession: false } });
    const signRes = await client.auth.signInWithPassword({ email, password: pw });
    if (signRes.error) throw new Error(`Failed sign-in ${label}: ${signRes.error.message}`);
    return { uid, client: client as unknown as LooseDb };
  }

  beforeAll(async () => {
    const localEnv = loadLocalEnv();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || localEnv.NEXT_PUBLIC_SUPABASE_URL;
    const pubKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || localEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const secKey = process.env.SUPABASE_SECRET_KEY || localEnv.SUPABASE_SECRET_KEY;
    svc = createClient(url, secKey, { auth: { persistSession: false } });
    svcL = svc as unknown as LooseDb;

    const [{ data: c }, { data: ls }, { data: dts }] = await Promise.all([
      svc.from("countries").select("id").eq("code", "fr").single(),
      svc.from("levels").select("id, code").in("code", ["licence", "formation_pro"]),
      svc.from("document_types").select("id, code").is("agency_id", null).eq("is_active", true).order("sort_order").limit(4),
    ]);
    countryId = c!.id;
    licenceId = ls!.find((l) => l.code === "licence")!.id;
    proId = ls!.find((l) => l.code === "formation_pro")!.id;
    docBaseId = dts![0].id;
    docUnivOnlyId = dts![1].id;
    docProOnlyId = dts![2].id;
    docSharedId = dts![3].id;

    const slug = `${tag}-${runId}`.toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const [aRes, bRes] = await Promise.all([
      svcL.from("agencies").insert({ slug: `${slug}-a`, name: `${tag} Agency A`, saas_name: "Test A", primary_color: "#2563eb", onboarding_completed: true }).select("id").single(),
      svcL.from("agencies").insert({ slug: `${slug}-b`, name: `${tag} Agency B`, saas_name: "Test B", primary_color: "#0f766e", onboarding_completed: true }).select("id").single(),
    ]);
    if (aRes.error || !aRes.data || bRes.error || !bRes.data) throw new Error(`Agencies insert failed: ${aRes.error?.message ?? bRes.error?.message}`);
    agencyA = String(aRes.data.id);
    agencyB = String(bRes.data.id);

    const [uA, uB] = await Promise.all([
      makeAgencyUser(agencyA, "a", url, pubKey),
      makeAgencyUser(agencyB, "b", url, pubKey),
    ]);
    empAId = uA.uid; empA = uA.client;
    empBId = uB.uid; empB = uB.client;

    await svcL.from("base_requirements").insert([{ agency_id: agencyA, document_type_id: docBaseId, level_id: null, needs_translation: false, sort_order: 1 }]);
    await svcL.from("requirements").insert([
      { agency_id: agencyA, country_id: countryId, level_id: licenceId, document_type_id: docUnivOnlyId, needs_translation: true, sort_order: 10 },
      { agency_id: agencyA, country_id: countryId, level_id: licenceId, document_type_id: docSharedId, needs_translation: false, sort_order: 20 },
      { agency_id: agencyA, country_id: countryId, level_id: proId, document_type_id: docProOnlyId, needs_translation: false, sort_order: 10 },
      { agency_id: agencyA, country_id: countryId, level_id: proId, document_type_id: docSharedId, needs_translation: true, sort_order: 20 },
    ]);
  });

  afterAll(async () => {
    if (createdStudentId) await svc.from("students").delete().eq("id", createdStudentId);
    if (agencyA) {
      await svc.from("requirements").delete().eq("agency_id", agencyA);
      await svc.from("base_requirements").delete().eq("agency_id", agencyA);
    }
    for (const uid of [empAId, empBId]) {
      if (!uid) continue;
      await svc.from("profiles").delete().eq("id", uid);
      await svc.auth.admin.deleteUser(uid);
    }
    for (const aid of [agencyA, agencyB]) {
      if (aid) await svcL.from("agencies").delete().eq("id", aid);
    }
  });

  it("enforces study_path <-> level invariant in Postgres", async () => {
    const badCentre = await svcL.from("students").insert({
      agency_id: agencyA, first_name: "Bad", last_name: "Centre", country_id: countryId,
      level_id: licenceId, study_path: "training_center", assigned_to: empAId, created_by: empAId,
    }).select("id").single();
    expect(badCentre.error?.message).toMatch(/formation_pro/i);

    const badUniv = await svcL.from("students").insert({
      agency_id: agencyA, first_name: "Bad", last_name: "Univ", country_id: countryId,
      level_id: proId, study_path: "university", assigned_to: empAId, created_by: empAId,
    }).select("id").single();
    expect(badUniv.error?.message).toMatch(/formation_pro/i);
  });

  it("computes effective_requirements for all 3 choices with deduplicated union and OR translation", async () => {
    const rUni = await empA.rpc("effective_requirements", { p_country_id: countryId, p_level_id: licenceId, p_study_path: "university" });
    const rPro = await empA.rpc("effective_requirements", { p_country_id: countryId, p_level_id: proId, p_study_path: "training_center" });
    const rBoth = await empA.rpc("effective_requirements", { p_country_id: countryId, p_level_id: licenceId, p_study_path: "both" });

    const uniRows = rUni.data as Array<{ document_type_id: string; needs_translation: boolean }>;
    const proRows = rPro.data as Array<{ document_type_id: string; needs_translation: boolean }>;
    const bothRows = rBoth.data as Array<{ document_type_id: string; needs_translation: boolean }>;

    expect(uniRows.map((x) => x.document_type_id).sort()).toEqual([docBaseId, docUnivOnlyId, docSharedId].sort());
    expect(uniRows.find((x) => x.document_type_id === docSharedId)?.needs_translation).toBe(false);
    expect(proRows.map((x) => x.document_type_id).sort()).toEqual([docBaseId, docProOnlyId, docSharedId].sort());
    expect(bothRows).toHaveLength(4);
    expect(new Set(bothRows.map((x) => x.document_type_id))).toEqual(new Set([docBaseId, docUnivOnlyId, docProOnlyId, docSharedId]));
    expect(bothRows.find((x) => x.document_type_id === docSharedId)?.needs_translation).toBe(true);
  });

  it("preserves uploaded document when changing study_path and isolates agencies", async () => {
    const created = await empA.from("students").insert({
      agency_id: agencyA, first_name: "Safe", last_name: `${tag}`, country_id: countryId,
      level_id: licenceId, study_path: "both", assigned_to: empAId, created_by: empAId,
    }).select("id").single();
    expect(created.error).toBeNull();
    createdStudentId = String(created.data!.id);

    const { data: proDoc } = await svc.from("student_documents").select("id").eq("student_id", createdStudentId).eq("document_type_id", docProOnlyId).single();
    expect(proDoc?.id).toBeTruthy();
    const { error: fileErr } = await svc.from("document_files").insert({
      student_document_id: proDoc!.id, student_id: createdStudentId,
      storage_path: `${createdStudentId}/${proDoc!.id}/keep.pdf`,
      mime_type: "application/pdf", size: 1200, uploaded_by: empAId,
    });
    expect(fileErr).toBeNull();

    const upd = await empA.from("students").update({ study_path: "university" }).eq("id", createdStudentId);
    expect(upd.error).toBeNull();

    const { data: kept } = await svc.from("student_documents").select("id, is_required").eq("id", proDoc!.id).maybeSingle();
    expect(kept).not.toBeNull();
    expect(kept?.is_required).toBe(false);

    const crossRead = await empB.from("students").select("id").eq("id", createdStudentId);
    expect(crossRead.data ?? []).toEqual([]);

    const searchA = await empA.rpc("search_students", { p_study_path: "university", p_q: tag });
    const searchB = await empB.rpc("search_students", { p_study_path: "university", p_q: tag });
    expect((searchA.data as { total_count: number }).total_count).toBe(1);
    expect((searchB.data as { total_count: number }).total_count).toBe(0);
  });
});
