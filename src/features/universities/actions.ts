"use server";

import { revalidatePath } from "next/cache";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { persistDraftExtras, type DraftExtrasResult } from "./draft-extras-persistence";
import {
  reportUniversitySchema,
  toggleFavouriteSchema,
  universityFormSchema,
  universityProgramSchema,
  type UniversityActionErrorKey,
} from "./schemas";

function revalidateUniversityPaths(universityId?: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/universities`);
    revalidatePath(`/${loc}/universities/favourites`);
    revalidatePath(`/${loc}/universities/fields`);
    revalidatePath(`/${loc}/universities/compare`);
    if (universityId) revalidatePath(`/${loc}/universities/${universityId}`);
  }
}

async function syncUniversityFormRelations(
  supabase: StaffSession["supabase"],
  universityId: string,
  levelIds: string[],
  studyFieldIds: string[],
) {
  await supabase.from("university_levels").delete().eq("university_id", universityId);
  if (levelIds.length > 0) {
    await supabase.from("university_levels").insert(
      levelIds.map((level_id) => ({ university_id: universityId, level_id })),
    );
  }
  await supabase.from("university_study_fields").delete().eq("university_id", universityId);
  if (studyFieldIds.length > 0) {
    await supabase.from("university_study_fields").insert(
      studyFieldIds.map((study_field_id) => ({ university_id: universityId, study_field_id })),
    );
  }
}

function trimOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function parseEmailDomains(raw: string | undefined): string[] {
  const domains = (raw ?? "")
    .split(/[,\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(domains)];
}

function buildUniversityMutationPayload(data: ReturnType<typeof universityFormSchema.parse>) {
  const isFree = data.isFree === true || data.defaultFeeAmount === 0;
  const feeFields = isFree
    ? { default_fee_amount: 0, is_free: true, fee_currency: data.feeCurrency ?? null }
    : data.defaultFeeAmount === null
      ? { default_fee_amount: null, is_free: false, fee_currency: null }
      : typeof data.defaultFeeAmount === "number"
        ? { default_fee_amount: data.defaultFeeAmount, is_free: false, fee_currency: data.feeCurrency ?? null }
        : {};
  return {
    kind: data.kind,
    name: data.name.trim(),
    country_id: data.countryId,
    city: trimOrNull(data.city),
    region: trimOrNull(data.region),
    website_url: trimOrNull(data.websiteUrl),
    application_url: trimOrNull(data.applicationUrl),
    contact_email: trimOrNull(data.contactEmail),
    phone: trimOrNull(data.phone),
    accepts_tunisian: data.acceptsTunisian,
    offers_doctorate: data.offersDoctorate,
    how_to_apply: trimOrNull(data.howToApply),
    language_requirement: trimOrNull(data.languageRequirement),
    doctorate_how_to_apply: trimOrNull(data.doctorateHowToApply),
    doctorate_language_requirement: trimOrNull(data.doctorateLanguageRequirement),
    teaching_languages: data.teachingLanguages,
    email_domains: parseEmailDomains(data.emailDomainsText),
    notes: trimOrNull(data.notes),
    ...feeFields,
  };
}

function hasInvalidPaidFee(data: ReturnType<typeof universityFormSchema.parse>): boolean {
  return data.isFree !== true && typeof data.defaultFeeAmount === "number" && data.defaultFeeAmount > 0 && !data.feeCurrency;
}

async function upsertUniversityRecord(
  session: StaffSession,
  data: ReturnType<typeof universityFormSchema.parse>,
  payload: ReturnType<typeof buildUniversityMutationPayload>,
): Promise<string | null> {
  if (data.universityId) {
    const { error } = await session.supabase.from("universities").update(payload).eq("id", data.universityId);
    return error ? null : data.universityId;
  }
  const { data: created, error } = await session.supabase
    .from("universities")
    .insert({ ...payload, source: "staff_manual", last_checked_at: new Date().toISOString(), created_by: session.user.id, is_active: true })
    .select("id")
    .single();
  return error || !created ? null : created.id;
}

export async function saveUniversityAction(input: unknown): Promise<{
  ok?: boolean;
  universityId?: string;
  warnings?: DraftExtrasResult["warnings"];
  skippedDuplicateProgramsCount?: number;
  errorKey?: UniversityActionErrorKey;
}> {
  const parsed = universityFormSchema.safeParse(input);
  if (!parsed.success || hasInvalidPaidFee(parsed.data)) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const universityId = await upsertUniversityRecord(session, parsed.data, buildUniversityMutationPayload(parsed.data));
  if (!universityId) return { errorKey: "actionFailed" };

  await syncUniversityFormRelations(session.supabase, universityId, parsed.data.levelIds, parsed.data.studyFieldIds);
  const extras = await persistDraftExtras(session.supabase, universityId, parsed.data);
  revalidateUniversityPaths(universityId);
  return {
    ok: true,
    universityId,
    warnings: extras.warnings,
    skippedDuplicateProgramsCount: extras.skippedDuplicateProgramsCount,
  };
}

export async function toggleFavouriteAction(input: {
  universityId: string;
  favourite: boolean;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: UniversityActionErrorKey }> {
  const parsed = toggleFavouriteSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const res = parsed.data.favourite
    ? await session.supabase.from("university_favourites").upsert({ university_id: parsed.data.universityId, user_id: session.user.id }, { onConflict: "university_id,user_id", ignoreDuplicates: true })
    : await session.supabase.from("university_favourites").delete().eq("university_id", parsed.data.universityId).eq("user_id", session.user.id);

  if (res.error) return { errorKey: "actionFailed" };
  revalidateUniversityPaths(parsed.data.universityId);
  return { ok: true };
}

export async function reportUniversityAction(input: {
  universityId: string;
  message: string;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: UniversityActionErrorKey }> {
  const parsed = reportUniversitySchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { error } = await session.supabase.from("university_reports").insert({
    university_id: parsed.data.universityId,
    reported_by: session.user.id,
    message: parsed.data.message.trim(),
    status: "open",
  });
  if (error) return { errorKey: "actionFailed" };
  revalidateUniversityPaths(parsed.data.universityId);
  return { ok: true };
}

export async function addUniversityProgramAction(input: unknown): Promise<{
  ok?: boolean;
  errorKey?: UniversityActionErrorKey;
}> {
  const parsed = universityProgramSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { error } = await session.supabase.from("university_programs").insert({
    university_id: parsed.data.universityId,
    name: parsed.data.name.trim(),
    study_field_id: parsed.data.studyFieldId || null,
    level_id: parsed.data.levelId || null,
    teaching_language: parsed.data.teachingLanguage?.trim() || null,
    url: parsed.data.url?.trim() || null,
    notes: parsed.data.notes?.trim() || null,
    is_active: true,
  });
  if (error) return { errorKey: "actionFailed" };
  revalidateUniversityPaths(parsed.data.universityId);
  return { ok: true };
}
