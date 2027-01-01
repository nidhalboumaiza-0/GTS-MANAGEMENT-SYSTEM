"use server";

import { revalidatePath } from "next/cache";
import { FORMATION_PRO_LEVEL_CODE, TRAINING_CENTER_KIND } from "@/features/universities";
import { routing } from "@/i18n/routing";
import { requireAdmin, requireUser } from "@/lib/auth";
import { safeExternalHref } from "./helpers";
import { setTrainingCentreActiveSchema, trainingCentreFormSchema, type TrainingCentreFormInput } from "./schemas";
import type { TrainingActionErrorKey } from "./types";

type LooseMutationDb = {
  from: (table: string) => {
    upsert: (val: Record<string, unknown> | Array<Record<string, unknown>>, opts?: { onConflict?: string }) => Promise<{ error: { message: string } | null }>;
    insert: (val: Record<string, unknown>) => { select: (c: string) => { single: () => Promise<{ data: { id: string } | null; error: { message: string } | null }> } };
    update: (val: Record<string, unknown>) => { eq: (c: string, v: unknown) => Promise<{ error: { message: string } | null }> };
    delete: () => { eq: (c: string, v: unknown) => Promise<{ error: { message: string } | null }> };
  };
};

const optStr = (v?: string) => (v?.trim() ? v.trim() : null);
const triBool = (v: "yes" | "no" | "unknown"): boolean | null => (v === "yes" ? true : v === "no" ? false : null);

function parseIntakeText(raw?: string): number[] | null {
  if (!raw?.trim()) return null;
  const nums = raw.split(/[,;\s]+/).map((s) => Number.parseInt(s, 10)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);
  return nums.length > 0 ? [...new Set(nums)].sort((a, b) => a - b) : null;
}

function buildUniversityRow(d: TrainingCentreFormInput, userId: string, isEdit: boolean) {
  return {
    kind: TRAINING_CENTER_KIND,
    name: d.name.trim(),
    country_id: d.countryId,
    city: optStr(d.city),
    region: optStr(d.region),
    website_url: safeExternalHref(d.websiteUrl),
    contact_email: optStr(d.contactEmail),
    phone: optStr(d.phone),
    accepts_tunisian: d.acceptsNonEu !== "no",
    language_requirement: optStr(d.languageLevel),
    teaching_languages: d.teachingLanguages,
    offers_doctorate: false,
    notes: optStr(d.notes),
    ...(isEdit ? {} : { source: "staff_manual", created_by: userId, is_active: true, is_free: true, default_fee_amount: null, fee_currency: null }),
  };
}

function buildDetailsRow(d: TrainingCentreFormInput, centreId: string) {
  const sourceUrls = (d.sourceUrlsText ?? "").split(/\r?\n/).map((s) => safeExternalHref(s)).filter((x): x is string => x !== null);
  return {
    university_id: centreId,
    name_en: optStr(d.nameEn),
    ownership: d.ownership || null,
    accepts_non_eu: d.acceptsNonEu,
    student_visa: d.studentVisa,
    visa_type: optStr(d.visaType),
    visa_notes: optStr(d.visaNotes),
    state_recognised: triBool(d.stateRecognised),
    recognition: optStr(d.recognition),
    accommodation_help: triBool(d.accommodationHelp),
    minimum_diploma: optStr(d.minimumDiploma),
    entrance_selection: optStr(d.entranceSelection),
    language_level: optStr(d.languageLevel),
    age_requirement: optStr(d.ageRequirement),
    source_urls: sourceUrls,
    last_checked_on: optStr(d.lastCheckedOn),
    edited_by_human: true,
  };
}

async function syncProgrammes(db: LooseMutationDb, centreId: string, levelId: string | null, progs: TrainingCentreFormInput["programmes"]) {
  for (const p of progs) {
    const payload: Record<string, unknown> = {
      university_id: centreId,
      name: p.name.trim(),
      diploma_name: optStr(p.diplomaName),
      study_field_id: optStr(p.studyFieldId),
      level_id: levelId,
      teaching_language: optStr(p.teachingLanguage),
      tuition_text: optStr(p.tuitionText),
      duration_months: p.durationMonths === "" || p.durationMonths === undefined ? null : Number(p.durationMonths),
      eqf_level: p.eqfLevel === "" || p.eqfLevel === undefined ? null : Number(p.eqfLevel),
      is_apprenticeship: triBool(p.isApprenticeship),
      intake_months: parseIntakeText(p.intakeMonthsText),
      application_deadline_text: optStr(p.applicationDeadlineText),
      is_free: true,
      fee_amount: null,
      fee_currency: null,
    };
    if (p.id) {
      await db.from("university_programs").update(payload).eq("id", p.id);
    } else {
      await db.from("university_programs").insert({ ...payload, is_active: true });
    }
  }
}

async function upsertParentCentre(
  session: Awaited<ReturnType<typeof requireUser>>,
  d: TrainingCentreFormInput,
): Promise<{ centreId?: string; errorKey?: TrainingActionErrorKey }> {
  const isEdit = Boolean(d.id);
  const univRow = buildUniversityRow(d, session.user.id, isEdit);
  if (isEdit) {
    const { error } = await session.supabase.from("universities").update(univRow).eq("id", d.id!).eq("kind", TRAINING_CENTER_KIND);
    if (error) return { errorKey: session.profile.role === "admin" ? "actionFailed" : "forbidden" };
    return { centreId: d.id! };
  }
  const { data: created, error } = await session.supabase.from("universities").insert(univRow).select("id").single();
  if (error || !created) return { errorKey: "actionFailed" };
  return { centreId: created.id };
}

export async function saveTrainingCentreAction(raw: unknown): Promise<{ ok?: boolean; id?: string; errorKey?: TrainingActionErrorKey }> {
  const parsed = trainingCentreFormSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const d = parsed.data;
  const session = await requireUser({ locale: d.locale, mode: "action" });
  const db = session.supabase as unknown as LooseMutationDb;

  const saved = await upsertParentCentre(session, d);
  if (!saved.centreId) return { errorKey: saved.errorKey ?? "actionFailed" };
  const centreId = saved.centreId;

  const { error: detErr } = await db.from("training_center_details").upsert(buildDetailsRow(d, centreId), { onConflict: "university_id" });
  if (detErr) return { errorKey: "actionFailed" };

  const { data: fpLevel } = await session.supabase.from("levels").select("id").eq("code", FORMATION_PRO_LEVEL_CODE).maybeSingle();
  if (fpLevel?.id) await db.from("university_levels").upsert({ university_id: centreId, level_id: fpLevel.id }, { onConflict: "university_id,level_id" });
  await session.supabase.from("university_study_fields").delete().eq("university_id", centreId);
  if (d.studyFieldIds.length > 0) await session.supabase.from("university_study_fields").insert(d.studyFieldIds.map((study_field_id) => ({ university_id: centreId, study_field_id })));
  await syncProgrammes(db, centreId, fpLevel?.id ?? null, d.programmes);

  for (const loc of routing.locales) { revalidatePath(`/${loc}/training-centres`); revalidatePath(`/${loc}/training-centres/${centreId}`); }
  return { ok: true, id: centreId };
}

export async function setTrainingCentreActiveAction(raw: unknown): Promise<{ ok?: boolean; errorKey?: TrainingActionErrorKey }> {
  const parsed = setTrainingCentreActiveSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase
    .from("universities")
    .update({ is_active: parsed.data.isActive })
    .eq("id", parsed.data.id)
    .eq("kind", TRAINING_CENTER_KIND);
  if (error) return { errorKey: "actionFailed" };
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/training-centres`);
    revalidatePath(`/${loc}/training-centres/${parsed.data.id}`);
  }
  return { ok: true };
}
