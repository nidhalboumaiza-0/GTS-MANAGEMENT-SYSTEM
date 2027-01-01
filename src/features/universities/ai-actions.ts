"use server";

import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { AiBudgetPausedError, AiDailyLimitError, AiNotConfiguredError } from "@/lib/ai";
import { FORMATION_PRO_LEVEL_CODE } from "./catalog-kinds";
import { findUniversityDuplicates } from "./ai/duplicate-check";
import { extractUniversityDraftFromText } from "./ai/extract-university";
import {
  dismissDomainSchema,
  duplicateCheckSchema,
  extractRequestSchema,
  flattenRequiredDocuments,
  translateRequestSchema,
  type UniversityDraftResult,
  type UniversityTranslationRecord,
} from "./ai/schemas";
import { generateValidatedTranslation } from "./ai/translate-university";
import { computeUniversitySourceHash } from "./ai/translation-guard";

function mapAiErrorKey(err: unknown): string {
  if (err instanceof AiNotConfiguredError) return "aiNotConfigured";
  if (err instanceof AiBudgetPausedError) return "aiPaused";
  if (err instanceof AiDailyLimitError) return "aiDailyLimit";
  if (err instanceof Error && err.message.startsWith("TRANSLATION_FACT_MISMATCH")) return "translationFactMismatch";
  return "actionFailed";
}

export async function extractUniversityFromTextAction(raw: unknown): Promise<{
  ok?: boolean; draft?: UniversityDraftResult; errorKey?: string;
}> {
  const parsed = extractRequestSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const [cRes, lRes, fRes] = await Promise.all([
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true),
    session.supabase.from("levels").select("id, code, name_fr, name_en").eq("is_active", true).neq("code", FORMATION_PRO_LEVEL_CODE),
    session.supabase.from("study_fields").select("id, code, name_fr, name_en").eq("is_active", true),
  ]);
  if (cRes.error || lRes.error || fRes.error) return { errorKey: "actionFailed" };
  try {
    const out = await extractUniversityDraftFromText({
      pastedText: parsed.data.pastedText,
      countries: (cRes.data ?? []).map((c) => ({ id: c.id, code: c.code, nameFr: c.name_fr, nameEn: c.name_en, nameAr: c.name_ar })),
      levels: (lRes.data ?? []).map((l) => ({ id: l.id, code: l.code, nameFr: l.name_fr, nameEn: l.name_en })),
      studyFields: (fRes.data ?? []).map((f) => ({ id: f.id, code: f.code, nameFr: f.name_fr, nameEn: f.name_en })),
      supabase: session.supabase,
      userId: session.user.id,
    });
    return { ok: true, draft: out.draft };
  } catch (err) {
    return { errorKey: mapAiErrorKey(err) };
  }
}

export async function checkUniversityDuplicatesAction(raw: unknown): Promise<{
  duplicates: Array<{ id: string; name: string; reason: "same_domain" | "similar_name" }>;
}> {
  const parsed = duplicateCheckSchema.safeParse(raw);
  if (!parsed.success) return { duplicates: [] };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data } = await session.supabase
    .from("universities")
    .select("id, name, country_id, website_url, email_domains")
    .eq("is_active", true)
    .limit(600);
  const rows = (data ?? []).map((r) => ({
    id: r.id, name: r.name, countryId: r.country_id, websiteUrl: r.website_url, emailDomains: r.email_domains ?? [],
  }));
  return { duplicates: findUniversityDuplicates(parsed.data, rows) };
}

function mapTranslationRow(row: { id: string; university_id: string; locale: string; source_hash: string; how_to_apply: string | null; language_requirement: string | null; required_documents: string[] | null; model: string | null; translated_at: string }): UniversityTranslationRecord {
  return {
    id: row.id, universityId: row.university_id, locale: row.locale === "ar" ? "ar" : "fr",
    sourceHash: row.source_hash, howToApply: row.how_to_apply, languageRequirement: row.language_requirement,
    requiredDocuments: row.required_documents ?? [], model: row.model, translatedAt: row.translated_at, isOutOfDate: false,
  };
}

async function findFreshCachedTranslation(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], uniId: string, locale: "fr" | "ar", currentHash: string) {
  const { data } = await supabase.from("university_translations")
    .select("id, university_id, locale, source_hash, how_to_apply, language_requirement, required_documents, model, translated_at")
    .eq("university_id", uniId).eq("locale", locale).maybeSingle();
  return data && data.source_hash === currentHash ? mapTranslationRow(data) : null;
}

export async function translateUniversityAction(raw: unknown): Promise<{
  ok?: boolean; translation?: UniversityTranslationRecord; errorKey?: string;
}> {
  const parsed = translateRequestSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: uni, error: uErr } = await session.supabase.from("universities")
    .select("id, how_to_apply, language_requirement, required_documents").eq("id", parsed.data.universityId).maybeSingle();
  if (uErr || !uni) return { errorKey: "notFound" };

  const reqDocs = flattenRequiredDocuments(uni.required_documents);
  const currentHash = computeUniversitySourceHash({ howToApply: uni.how_to_apply, languageRequirement: uni.language_requirement, requiredDocuments: reqDocs });
  if (!parsed.data.forceRefresh) {
    const cached = await findFreshCachedTranslation(session.supabase, uni.id, parsed.data.targetLocale, currentHash);
    if (cached) return { ok: true, translation: cached };
  }
  try {
    const out = await generateValidatedTranslation({ howToApply: uni.how_to_apply, languageRequirement: uni.language_requirement, requiredDocuments: reqDocs, targetLocale: parsed.data.targetLocale, supabase: session.supabase, userId: session.user.id });
    const { data: saved, error: sErr } = await session.supabase.from("university_translations").upsert({
      university_id: uni.id, locale: parsed.data.targetLocale, source_hash: out.sourceHash,
      how_to_apply: out.howToApply, language_requirement: out.languageRequirement,
      required_documents: out.requiredDocuments, model: out.modelId, translated_by: session.user.id, translated_at: new Date().toISOString(),
    }, { onConflict: "university_id,locale" }).select("id, university_id, locale, source_hash, how_to_apply, language_requirement, required_documents, model, translated_at").single();
    if (sErr || !saved) return { errorKey: "actionFailed" };
    for (const loc of routing.locales) revalidatePath(`/${loc}/universities/${uni.id}`);
    return { ok: true, translation: mapTranslationRow(saved) };
  } catch (err) {
    return { errorKey: mapAiErrorKey(err) };
  }
}

export async function dismissUniversityDomainAction(raw: unknown): Promise<{ ok?: boolean; errorKey?: string }> {
  const parsed = dismissDomainSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase
    .from("dismissed_university_domains")
    .upsert({ domain: parsed.data.domain.toLowerCase(), dismissed_by: session.user.id }, { onConflict: "domain" });
  if (error) return { errorKey: "actionFailed" };
  for (const loc of routing.locales) revalidatePath(`/${loc}/digest`);
  return { ok: true };
}
