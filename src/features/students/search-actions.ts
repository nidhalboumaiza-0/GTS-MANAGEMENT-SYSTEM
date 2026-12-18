"use server";

import { z } from "zod";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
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

export async function globalStudentSearchAction(input: {
  query: string;
  locale: AppLocale;
}): Promise<{ ok: boolean; hits: GlobalSearchStudentHit[] }> {
  const parsed = globalSearchSchema.safeParse(input);
  if (!parsed.success) return { ok: true, hits: [] };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const col = parsed.data.locale === "fr" ? "name_fr" : parsed.data.locale === "ar" ? "name_ar" : "name_en";

  const [rpcRes, countriesRes, levelsRes] = await Promise.all([
    session.supabase.rpc("search_students", {
      p_tab: "all",
      p_q: parsed.data.query,
      p_page: 1,
      p_page_size: 8,
    }),
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    session.supabase.from("levels").select("id, name_fr, name_en, name_ar"),
  ]);

  if (rpcRes.error || !rpcRes.data) return { ok: false, hits: [] };
  const payload = rpcRes.data as { items?: RpcSearchRow[] };
  const countries = new Map((countriesRes.data ?? []).map((c) => [c.id, { code: c.code, name: c[col] }]));
  const levels = new Map((levelsRes.data ?? []).map((l) => [l.id, l[col]]));
  const rawItems = payload.items ?? [];
  const photoUrlMap = await signStudentPhotoUrls(
    session.supabase,
    rawItems.map((r) => r.photo_path),
  );

  const hits: GlobalSearchStudentHit[] = rawItems.map((r) => {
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

  return { ok: true, hits };
}
