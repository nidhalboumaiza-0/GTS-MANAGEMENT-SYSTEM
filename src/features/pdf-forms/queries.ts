import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { isIdentityAiEnabled } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { STUDENT_IDENTITY_COLUMNS } from "./identity-columns";
import { getVerifiedPresetByHash } from "./presets/cerfa-14571-06";
import type { MappingStatus, PdfFormFieldBox, PdfFormTemplateSummary, StudentIdentityRecord } from "./types";

function mapIdentity(row: Omit<Database["public"]["Tables"]["student_identity"]["Row"], "created_at" | "updated_at"> | null): StudentIdentityRecord | null {
  if (!row) return null;
  return {
    studentId: row.student_id, birthDate: row.birth_date, birthPlace: row.birth_place,
    birthCountry: row.birth_country, nationality: row.nationality,
    sex: (row.sex as StudentIdentityRecord["sex"]) ?? null,
    maritalStatus: (row.marital_status as StudentIdentityRecord["maritalStatus"]) ?? null,
    fatherName: row.father_name, motherName: row.mother_name,
    nationalIdNumber: row.national_id_number, passportIssueDate: row.passport_issue_date,
    passportIssuingAuthority: row.passport_issuing_authority, aiConsentOn: row.ai_consent_on,
    confirmedBy: row.confirmed_by, confirmedAt: row.confirmed_at,
  };
}

export async function getStudentIdentityData(locale: AppLocale, studentId: string): Promise<{ identity: StudentIdentityRecord | null; identityAiEnabled: boolean }> {
  const session = await requireUser({ locale });
  const { data } = await session.supabase.from("student_identity").select(STUDENT_IDENTITY_COLUMNS).eq("student_id", studentId).maybeSingle();
  return { identity: mapIdentity(data), identityAiEnabled: isIdentityAiEnabled() };
}

export async function getStudentSavedForms(locale: AppLocale, studentId: string) {
  const session = await requireUser({ locale });
  const { data } = await session.supabase
    .from("student_saved_forms")
    .select("id, template_id, application_id, form_name, storage_path, created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(50);
  return data ?? [];
}

function resolveMappedPresetFields(r: { file_hash: string; form_type: string; mapping: unknown; mapping_status: string; mapping_error: string | null; mapping_edited_by_human: boolean }) {
  const preset = getVerifiedPresetByHash(r.file_hash);
  const edited = Boolean(r.mapping_edited_by_human);
  const usePreset = Boolean(preset && !edited);
  return {
    formType: usePreset ? ("flat" as const) : (r.form_type as "fillable" | "flat"),
    mapping: usePreset ? preset!.mapping : (Array.isArray(r.mapping) ? (r.mapping as unknown as PdfFormFieldBox[]) : []),
    mappingStatus: usePreset ? ("ready" as MappingStatus) : ((r.mapping_status as MappingStatus) ?? "pending"),
    mappingError: usePreset ? null : (r.mapping_error ?? null),
    mappingEditedByHuman: edited,
    presetAvailable: Boolean(preset && edited),
  };
}

function mapTemplateSummaryRow(
  r: {
    id: string; name: string; country_id: string | null; storage_path: string; file_hash: string;
    form_type: string; page_count: number; file_size: number; mapping: unknown; mapping_status: string;
    mapping_error: string | null; mapping_edited_by_human: boolean; ai_mapped_at: string | null;
    is_active: boolean; created_at: string; created_by: string | null; countries: unknown;
  },
  userId: string,
  isAdmin: boolean,
): PdfFormTemplateSummary {
  const mapped = resolveMappedPresetFields(r);
  return {
    id: r.id, name: r.name, countryId: r.country_id,
    countryCode: (r.countries as { code?: string } | null)?.code ?? null,
    storagePath: r.storage_path, fileHash: r.file_hash,
    pageCount: r.page_count, fileSize: r.file_size,
    aiMappedAt: r.ai_mapped_at, isActive: r.is_active, createdAt: r.created_at,
    canReplacePreset: isAdmin || r.created_by === userId,
    ...mapped,
  };
}

export async function getPdfFormTemplates(locale: AppLocale): Promise<PdfFormTemplateSummary[]> {
  const session = await requireUser({ locale });
  const { data } = await session.supabase
    .from("pdf_form_templates")
    .select("id, name, country_id, storage_path, file_hash, form_type, page_count, file_size, mapping, mapping_status, mapping_error, mapping_edited_by_human, ai_mapped_at, is_active, created_at, created_by, countries(code)")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(100);
  const isAdmin = session.profile.role === "admin";
  return (data ?? []).map((r) => mapTemplateSummaryRow(r, session.user.id, isAdmin));
}

export async function getStudentFormsPageBundle(locale: AppLocale, studentId: string) {
  const session = await requireUser({ locale });
  const [stuRes, templates, savedForms, appsRes, canEditRes, idRes] = await Promise.all([
    session.supabase.from("students").select("id, first_name, last_name, country_id").eq("id", studentId).maybeSingle(),
    getPdfFormTemplates(locale),
    getStudentSavedForms(locale, studentId),
    session.supabase
      .from("applications")
      .select("id, status, universities!applications_university_id_fkey(name), university_programs(name)")
      .eq("student_id", studentId)
      .order("applied_on", { ascending: false }),
    session.supabase.rpc("can_edit_student", { target_student_id: studentId }),
    session.supabase.from("student_identity").select(STUDENT_IDENTITY_COLUMNS).eq("student_id", studentId).maybeSingle(),
  ]);
  if (!stuRes.data) return null;
  return {
    student: { id: stuRes.data.id, fullName: `${stuRes.data.first_name} ${stuRes.data.last_name}`.trim(), countryId: stuRes.data.country_id },
    canEdit: Boolean(canEditRes.data),
    identity: mapIdentity(idRes.data),
    templates,
    savedForms,
    applications: (appsRes.data ?? []).map((a) => ({
      id: a.id, status: a.status,
      label: `${(a.universities as { name?: string } | null)?.name ?? ""}${(a.university_programs as { name?: string } | null)?.name ? ` — ${(a.university_programs as { name?: string } | null)?.name}` : ""}`,
    })),
  };
}
