import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { isIdentityAiEnabled } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import type { MappingStatus, PdfFormFieldBox, PdfFormTemplateSummary, StudentIdentityRecord } from "./types";

function mapIdentity(row: Database["public"]["Tables"]["student_identity"]["Row"] | null): StudentIdentityRecord | null {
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
  const { data } = await session.supabase.from("student_identity").select("*").eq("student_id", studentId).maybeSingle();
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

export async function getPdfFormTemplates(locale: AppLocale): Promise<PdfFormTemplateSummary[]> {
  const session = await requireUser({ locale });
  const { data } = await session.supabase
    .from("pdf_form_templates")
    .select("id, name, country_id, storage_path, file_hash, form_type, page_count, file_size, mapping, mapping_status, mapping_error, mapping_edited_by_human, ai_mapped_at, is_active, created_at, countries(code)")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((r) => ({
    id: r.id, name: r.name, countryId: r.country_id,
    countryCode: (r.countries as { code?: string } | null)?.code ?? null,
    storagePath: r.storage_path, fileHash: r.file_hash,
    formType: r.form_type as "fillable" | "flat",
    pageCount: r.page_count, fileSize: r.file_size,
    mapping: Array.isArray(r.mapping) ? (r.mapping as unknown as PdfFormFieldBox[]) : [],
    mappingStatus: (r.mapping_status as MappingStatus) ?? "pending",
    mappingError: r.mapping_error ?? null,
    mappingEditedByHuman: Boolean(r.mapping_edited_by_human),
    aiMappedAt: r.ai_mapped_at, isActive: r.is_active, createdAt: r.created_at,
  }));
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
    session.supabase.from("student_identity").select("*").eq("student_id", studentId).maybeSingle(),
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
