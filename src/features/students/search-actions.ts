"use server";

import { z } from "zod";
import { TRAINING_CENTER_KIND } from "@/features/universities";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { signStudentPhotoUrls } from "@/lib/supabase/photo-urls";
import type { GlobalSearchStudentHit, StudentFileStatus } from "./types";

const globalSearchSchema = z.object({
  query: z.string().trim().min(1).max(120),
  locale: z.enum(routing.locales),
});

interface RpcSearchRow {
  id: string;
  first_name: string;
  last_name: string;
  name_ar: string | null;
  country_id: string;
  level_id: string;
  registered_on: string;
  status: StudentFileStatus;
  masked_passport: string | null;
  photo_path?: string | null;
}

export interface GlobalSearchUniversityHit {
  id: string;
  name: string;
  city: string | null;
  countryCode: string;
  kind?: "university" | "training_center";
}

async function runStudentsHitQuery(session: StaffSession, query: string, locale: AppLocale): Promise<GlobalSearchStudentHit[]> {
  const col = locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
  const [rpcRes, countriesRes, levelsRes] = await Promise.all([
    session.supabase.rpc("search_students", { p_tab: "all", p_q: query, p_page: 1, p_page_size: 6 }),
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    session.supabase.from("levels").select("id, name_fr, name_en, name_ar"),
  ]);
  if (rpcRes.error || !rpcRes.data) return [];
  const rawItems = ((rpcRes.data as { items?: RpcSearchRow[] }).items) ?? [];
  const photoUrlMap = await signStudentPhotoUrls(session.supabase, rawItems.map((r) => r.photo_path));
  const countries = new Map((countriesRes.data ?? []).map((c) => [c.id, { code: c.code, name: c[col] }]));
  const levels = new Map((levelsRes.data ?? []).map((l) => [l.id, l[col]]));

  return rawItems.map((r) => {
    const c = countries.get(r.country_id);
    return {
      id: r.id,
      fullName: `${r.first_name} ${r.last_name}`.trim(),
      nameAr: r.name_ar,
      countryCode: c?.code ?? "",
      countryName: c?.name ?? "",
      levelName: levels.get(r.level_id) ?? "",
      status: r.status,
      registeredOn: r.registered_on,
      maskedPassport: r.masked_passport,
      photoUrl: r.photo_path ? (photoUrlMap.get(r.photo_path) ?? null) : null,
    };
  });
}

async function runCatalogHitQuery(
  session: StaffSession,
  query: string,
  mode: "university" | "training_center",
): Promise<GlobalSearchUniversityHit[]> {
  const sanitized = query.replace(/[,()%_\\]/g, " ").trim();
  if (!sanitized) return [];
  const pattern = `%${sanitized}%`;
  const baseQuery = session.supabase
    .from("universities")
    .select("id, name, city, country_id")
    .eq("is_active", true);
  const filteredQuery = mode === "training_center"
    ? baseQuery.eq("kind", TRAINING_CENTER_KIND)
    : baseQuery.neq("kind", TRAINING_CENTER_KIND);
  const [univRes, countriesRes] = await Promise.all([
    filteredQuery
      .or(`name.ilike.${pattern},city.ilike.${pattern}`)
      .order("name", { ascending: true })
      .limit(5),
    session.supabase.from("countries").select("id, code"),
  ]);
  if (univRes.error || !univRes.data) return [];
  const codeById = new Map((countriesRes.data ?? []).map((c) => [c.id, c.code]));
  return univRes.data.map((u) => ({
    id: u.id,
    name: u.name,
    city: u.city,
    countryCode: codeById.get(u.country_id) ?? "",
    kind: mode,
  }));
}

export async function globalStudentSearchAction(input: {
  query: string;
  locale: AppLocale;
}): Promise<{ ok: boolean; hits: GlobalSearchStudentHit[] }> {
  const parsed = globalSearchSchema.safeParse(input);
  if (!parsed.success) return { ok: true, hits: [] };
  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const hits = await runStudentsHitQuery(session, parsed.data.query, parsed.data.locale);
  return { ok: true, hits };
}

export async function globalCommandSearchAction(input: {
  query: string;
  locale: AppLocale;
}): Promise<{
  ok: boolean;
  students: GlobalSearchStudentHit[];
  universities: GlobalSearchUniversityHit[];
  trainingCentres: GlobalSearchUniversityHit[];
  isAdmin: boolean;
}> {
  const parsed = globalSearchSchema.safeParse(input);
  if (!parsed.success) return { ok: true, students: [], universities: [], trainingCentres: [], isAdmin: false };
  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const [students, universities, trainingCentres] = await Promise.all([
    runStudentsHitQuery(session, parsed.data.query, parsed.data.locale),
    runCatalogHitQuery(session, parsed.data.query, "university"),
    runCatalogHitQuery(session, parsed.data.query, "training_center"),
  ]);
  return { ok: true, students, universities, trainingCentres, isAdmin: session.profile.role === "admin" };
}
