"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { FORMATION_PRO_LEVEL_CODE } from "@/features/universities";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { fetchCascadeCountryCatalog, localeNameCol } from "./queries-helpers";
import {
  createInlineProgramSchema,
  createInlineUniversitySchema,
  type ApplicationActionErrorKey,
} from "./schemas";
import type { CascadeProgramOption, CascadeUniversityOption } from "./types";

export async function getCascadeCatalogAction(input: {
  countryId: string;
  targetType?: "university" | "training_center";
  locale: AppLocale;
}): Promise<{ ok?: boolean; universities?: CascadeUniversityOption[]; errorKey?: ApplicationActionErrorKey }> {
  const parsed = z.object({
    countryId: z.string().uuid(),
    targetType: z.enum(["university", "training_center"]).optional().default("university"),
    locale: z.enum(routing.locales),
  }).safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const col = localeNameCol(parsed.data.locale);
  const [levelsRes, fieldsRes] = await Promise.all([
    session.supabase.from("levels").select("id, name_fr, name_en, name_ar").eq("is_active", true).neq("code", FORMATION_PRO_LEVEL_CODE),
    session.supabase.from("study_fields").select("id, name_fr, name_en, name_ar").eq("is_active", true),
  ]);

  const levelNames = new Map((levelsRes.data ?? []).map((l) => [l.id, l[col]]));
  const fieldNames = new Map((fieldsRes.data ?? []).map((f) => [f.id, f[col]]));
  const universities = await fetchCascadeCountryCatalog(session.supabase, parsed.data.countryId, levelNames, fieldNames, parsed.data.targetType);
  return { ok: true, universities };
}

function buildInlineUniversityRow(d: z.infer<typeof createInlineUniversitySchema>, userId: string) {
  return {
    kind: d.kind,
    name: d.name.trim(),
    country_id: d.countryId,
    city: d.city.trim() || null,
    website_url: d.websiteUrl.trim() || null,
    application_url: d.applicationUrl.trim() || null,
    is_free: d.isFree,
    default_fee_amount: d.isFree ? null : d.defaultFeeAmount,
    fee_currency: d.isFree ? null : d.feeCurrency,
    source: "staff_manual",
    last_checked_at: new Date().toISOString(),
    created_by: userId,
    is_active: true,
  };
}

function toCascadeUniversityOption(
  id: string,
  d: z.infer<typeof createInlineUniversitySchema>,
  levelIds: string[],
  studyFieldIds: string[],
): CascadeUniversityOption {
  return {
    id, kind: d.kind, name: d.name.trim(), countryId: d.countryId,
    city: d.city.trim() || null, websiteUrl: d.websiteUrl.trim() || null, applicationUrl: d.applicationUrl.trim() || null,
    offersDoctorate: false, howToApply: null, languageRequirement: null,
    doctorateHowToApply: null, doctorateLanguageRequirement: null,
    requiredDocuments: { licence: [], master: [], doctorate: [] },
    isFree: d.isFree, defaultFeeAmount: d.isFree ? null : d.defaultFeeAmount, feeCurrency: d.isFree ? null : d.feeCurrency,
    levelIds, studyFieldIds, programs: [],
  };
}

async function attachInlineTrainingCentreMeta(
  session: Awaited<ReturnType<typeof requireUser>>,
  centreId: string,
  levelIds: string[],
) {
  const { data: proLevel } = await session.supabase.from("levels").select("id").eq("code", FORMATION_PRO_LEVEL_CODE).maybeSingle();
  if (proLevel?.id && !levelIds.includes(proLevel.id)) levelIds.push(proLevel.id);
  const sb = session.supabase as unknown as {
    from: (t: string) => { upsert: (v: Record<string, unknown>, o?: { onConflict?: string }) => Promise<unknown> };
  };
  await sb.from("training_center_details").upsert({
    university_id: centreId,
    accepts_non_eu: "unclear",
    student_visa: "unclear",
    edited_by_human: true,
  }, { onConflict: "university_id" });
}

export async function createInlineUniversityAction(input: unknown): Promise<{
  ok?: boolean;
  university?: CascadeUniversityOption;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = createInlineUniversitySchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const d = parsed.data;
  const session = await requireUser({ mode: "action", locale: d.locale });
  const { data: created, error } = await session.supabase
    .from("universities")
    .insert(buildInlineUniversityRow(d, session.user.id))
    .select("id")
    .single();
  if (error || !created) return { errorKey: "actionFailed" };

  const isTrainingCenter = d.kind === "training_center";
  const levelIds = [...new Set(d.levelIds)];
  if (isTrainingCenter) await attachInlineTrainingCentreMeta(session, created.id, levelIds);
  const studyFieldIds = [...new Set(d.studyFieldIds)];
  await Promise.all([
    levelIds.length > 0 ? session.supabase.from("university_levels").insert(levelIds.map((level_id) => ({ university_id: created.id, level_id }))) : Promise.resolve(),
    studyFieldIds.length > 0 ? session.supabase.from("university_study_fields").insert(studyFieldIds.map((study_field_id) => ({ university_id: created.id, study_field_id }))) : Promise.resolve(),
  ]);

  const slug = isTrainingCenter ? "training-centres" : "universities";
  for (const loc of routing.locales) revalidatePath(`/${loc}/${slug}`);
  const createdOpt = toCascadeUniversityOption(created.id, d, levelIds, studyFieldIds);
  if (isTrainingCenter) Object.assign(createdOpt, { studentVisa: "unclear", acceptsNonEu: "unclear" });
  return { ok: true, university: createdOpt };
}

function toCascadeProgramOption(
  id: string,
  d: z.infer<typeof createInlineProgramSchema>,
  levelName: string | null,
  studyFieldName: string | null,
): CascadeProgramOption {
  return {
    id, universityId: d.universityId, name: d.name.trim(),
    levelId: d.levelId || null, levelName,
    studyFieldId: d.studyFieldId || null, studyFieldName,
    teachingLanguage: d.teachingLanguage.trim() || null,
    isFree: d.isFree, feeAmount: d.isFree ? null : d.feeAmount, feeCurrency: d.isFree ? null : d.feeCurrency,
  };
}

async function fetchLevelAndFieldNames(
  session: Awaited<ReturnType<typeof requireUser>>,
  levelId: string,
  studyFieldId: string,
  locale: AppLocale,
) {
  const col = localeNameCol(locale);
  const [lvRes, fldRes] = await Promise.all([
    levelId ? session.supabase.from("levels").select("name_fr, name_en, name_ar").eq("id", levelId).maybeSingle() : Promise.resolve({ data: null }),
    studyFieldId ? session.supabase.from("study_fields").select("name_fr, name_en, name_ar").eq("id", studyFieldId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return { levelName: lvRes.data?.[col] ?? null, studyFieldName: fldRes.data?.[col] ?? null };
}

export async function createInlineProgramAction(input: unknown): Promise<{
  ok?: boolean;
  program?: CascadeProgramOption;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = createInlineProgramSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const d = parsed.data;
  const session = await requireUser({ mode: "action", locale: d.locale });
  const { data: created, error } = await session.supabase
    .from("university_programs")
    .insert({
      university_id: d.universityId, name: d.name.trim(),
      level_id: d.levelId || null, study_field_id: d.studyFieldId || null,
      teaching_language: d.teachingLanguage.trim() || null, is_free: d.isFree,
      fee_amount: d.isFree ? null : d.feeAmount, fee_currency: d.isFree ? null : d.feeCurrency, is_active: true,
    })
    .select("id")
    .single();
  if (error || !created) return { errorKey: "actionFailed" };

  const names = await fetchLevelAndFieldNames(session, d.levelId, d.studyFieldId, d.locale);
  for (const loc of routing.locales) revalidatePath(`/${loc}/universities/${d.universityId}`);
  return { ok: true, program: toCascadeProgramOption(created.id, d, names.levelName, names.studyFieldName) };
}
