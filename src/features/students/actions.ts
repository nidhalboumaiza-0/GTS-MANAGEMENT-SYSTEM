"use server";

import { FORMATION_PRO_LEVEL_CODE } from "@/features/universities";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { revalidateStudentPaths, type StudentActionResult } from "./action-helpers";
import { normalizeStudentPhone } from "./phone-utils";
import {
  checkDuplicatesSchema,
  studentFieldsSchema,
  updateStudentSchema,
  type CheckDuplicatesInput,
  type CreateStudentInput,
  type UpdateStudentInput,
} from "./schemas";
import type { DuplicateStudentMatch, StudentDuplicateReason } from "./types";

function localeNameCol(locale: AppLocale) {
  if (locale === "fr") return "name_fr";
  if (locale === "ar") return "name_ar";
  return "name_en";
}

function cleanOptionalText(value: string | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function buildStudentBaseFields(d: CreateStudentInput) {
  return {
    first_name: d.firstName,
    last_name: d.lastName,
    name_ar: cleanOptionalText(d.nameAr),
    phone: normalizeStudentPhone(d.phone),
    email: cleanOptionalText(d.email),
    application_email: cleanOptionalText(d.applicationEmail),
    address: cleanOptionalText(d.address),
    passport_number: cleanOptionalText(d.passportNumber),
    passport_expiry: cleanOptionalText(d.passportExpiry),
    country_id: d.countryId,
    study_path: d.studyPath,
    level_id: d.levelId,
    desired_study_field_id: cleanOptionalText(d.desiredStudyFieldId),
    note: cleanOptionalText(d.note),
  };
}

async function resolveAdminAssignee(
  supabase: StaffSession["supabase"],
  candidateId: string | undefined,
): Promise<string | null> {
  if (!candidateId) return null;
  const { data } = await supabase.from("profiles").select("id").eq("id", candidateId).eq("is_active", true).maybeSingle();
  return data?.id ?? null;
}

function asNullableArg(val: string | null | undefined): string {
  return (val || null) as unknown as string;
}

function buildDuplicateRpcArgs(d: CheckDuplicatesInput) {
  return {
    p_exclude_student_id: asNullableArg(d.excludeStudentId),
    p_email: asNullableArg(d.email),
    p_application_email: asNullableArg(d.applicationEmail),
    p_phone: asNullableArg(d.phone),
    p_passport_number: asNullableArg(d.passportNumber),
    p_first_name: asNullableArg(d.firstName),
    p_last_name: asNullableArg(d.lastName),
    p_name_ar: asNullableArg(d.nameAr),
  };
}

export async function checkStudentDuplicatesAction(input: CheckDuplicatesInput): Promise<{ matches: DuplicateStudentMatch[] }> {
  const parsed = checkDuplicatesSchema.safeParse(input);
  if (!parsed.success) return { matches: [] };
  const d = parsed.data;
  const session = await requireUser({ locale: d.locale, mode: "action" });
  const rpcArgs = buildDuplicateRpcArgs(d);
  const { data, error } = await session.supabase.rpc("find_student_duplicates", rpcArgs);
  if (error || !data?.length) return { matches: [] };

  const [countriesRes, levelsRes] = await Promise.all([
    session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    session.supabase.from("levels").select("id, name_fr, name_en, name_ar"),
  ]);
  const col = localeNameCol(d.locale);
  const countryById = new Map((countriesRes.data ?? []).map((c) => [c.id, { code: c.code, name: c[col] }]));
  const levelById = new Map((levelsRes.data ?? []).map((l) => [l.id, l[col]]));

  return {
    matches: data.map((row) => ({
      id: row.id,
      fullName: `${row.first_name} ${row.last_name}`.trim(),
      nameAr: row.name_ar,
      countryCode: countryById.get(row.country_id)?.code ?? "",
      countryName: countryById.get(row.country_id)?.name ?? "",
      levelName: levelById.get(row.level_id) ?? "",
      status: row.status,
      reasons: (row.match_reasons ?? []) as StudentDuplicateReason[],
    })),
  };
}

async function validateStudyPathLevel(
  supabase: StaffSession["supabase"],
  studyPath: CreateStudentInput["studyPath"],
  levelId: string,
): Promise<boolean> {
  const { data: lvl } = await supabase.from("levels").select("code").eq("id", levelId).maybeSingle();
  if (!lvl) return false;
  if (studyPath === "training_center") return lvl.code === FORMATION_PRO_LEVEL_CODE;
  return lvl.code !== FORMATION_PRO_LEVEL_CODE;
}

async function applyAdminUpdateFields(
  supabase: StaffSession["supabase"],
  payload: Database["public"]["Tables"]["students"]["Update"],
  d: UpdateStudentInput,
): Promise<boolean> {
  payload.registered_on = d.registeredOn;
  if (!d.assignedTo) return true;
  const resolved = await resolveAdminAssignee(supabase, d.assignedTo);
  if (!resolved) return false;
  payload.assigned_to = resolved;
  return true;
}

export async function createStudentAction(input: CreateStudentInput): Promise<StudentActionResult> {
  const parsed = studentFieldsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const d = parsed.data;
  const session = await requireUser({ locale: d.locale, mode: "action" });
  if (!(await validateStudyPathLevel(session.supabase, d.studyPath, d.levelId))) return { errorKey: "invalidInput" };
  const isAdmin = session.profile.role === "admin";
  let assignedTo = session.user.id;
  if (isAdmin && d.assignedTo) {
    const resolved = await resolveAdminAssignee(session.supabase, d.assignedTo);
    if (!resolved) return { errorKey: "invalidAssignee" };
    assignedTo = resolved;
  }
  const insertRow = { ...buildStudentBaseFields(d), agency_id: session.profile.agency_id, registered_on: d.registeredOn, created_by: session.user.id, assigned_to: assignedTo, status: "open" as const };
  const { data, error } = await session.supabase.from("students").insert(insertRow as unknown as Database["public"]["Tables"]["students"]["Insert"]).select("id").single();
  if (error || !data) return { errorKey: "actionFailed" };
  revalidateStudentPaths(data.id);
  return { ok: true, studentId: data.id };
}

export async function updateStudentAction(input: UpdateStudentInput): Promise<StudentActionResult> {
  const parsed = updateStudentSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const d = parsed.data;
  const session = await requireUser({ locale: d.locale, mode: "action" });
  if (!(await validateStudyPathLevel(session.supabase, d.studyPath, d.levelId))) return { errorKey: "invalidInput" };
  const isAdmin = session.profile.role === "admin";
  const { data: existingRaw } = await session.supabase.from("students").select("id, assigned_to, status, study_path" as "id").eq("id", d.studentId).maybeSingle();
  const existing = existingRaw as unknown as { id: string; assigned_to: string; status: string; study_path?: string } | null;
  if (!existing) return { errorKey: "notFound" };
  if (!isAdmin && (existing.assigned_to !== session.user.id || existing.status === "archived")) return { errorKey: "forbiddenEdit" };
  const payload = { ...buildStudentBaseFields(d), updated_at: new Date().toISOString() } as unknown as Database["public"]["Tables"]["students"]["Update"];
  if (isAdmin && !(await applyAdminUpdateFields(session.supabase, payload, d))) return { errorKey: "invalidAssignee" };
  const { error } = await session.supabase.from("students").update(payload).eq("id", d.studentId);
  if (error) return { errorKey: "actionFailed" };
  if (existing.study_path && existing.study_path !== d.studyPath) {
    await session.supabase.rpc("log_activity", { p_action: "study_path_changed", p_entity: "students", p_entity_id: d.studentId, p_student_id: d.studentId, p_details: { before: existing.study_path, after: d.studyPath } });
  }
  revalidateStudentPaths(d.studentId);
  return { ok: true, studentId: d.studentId };
}
