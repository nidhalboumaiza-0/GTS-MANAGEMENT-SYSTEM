import "server-only";
import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { buildCsvDocument } from "@/lib/csv";
import type { Database } from "@/lib/supabase/database.types";
import { getTodayInTunis } from "./passport-expiry";
import { buildStudentsQueryParams, type StudentsFilterState } from "./search-filters";
import { fetchStudentsSearchBundle, resolveActiveCountry } from "./search-queries-helpers";

const MISSING_UUID = "00000000-0000-0000-0000-000000000000";
type ExportRow = Database["public"]["Functions"]["export_students_csv"]["Returns"][number] & { study_path?: string | null };

function parseBool(v: "yes" | "no" | undefined): boolean | undefined {
  if (v === "yes") return true;
  if (v === "no") return false;
  return undefined;
}

function toSafeFilterAudit(f: StudentsFilterState) {
  const params = buildStudentsQueryParams({ ...f, q: undefined, page: 1 });
  return {
    tab: f.tab,
    query: params.toString() || null,
    hasSearchQuery: Boolean(f.q),
  };
}

function resolveExportIds(
  filters: StudentsFilterState,
  countries: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
  levels: Array<{ id: string; code: string }>,
  col: "name_fr" | "name_en" | "name_ar",
) {
  const activeCountry = resolveActiveCountry(countries, filters.countryCode, col);
  const countryId = filters.countryCode ? (activeCountry?.id ?? MISSING_UUID) : undefined;
  const targetLevel = filters.levelCode?.toLowerCase();
  const matchedLevel = targetLevel ? levels.find((l) => l.code.toLowerCase() === targetLevel) : undefined;
  const levelId = targetLevel ? (matchedLevel?.id ?? MISSING_UUID) : undefined;
  return { countryId, levelId };
}

async function formatStudentsCsvString(locale: AppLocale, rows: ExportRow[]): Promise<string> {
  const t = await getTranslations({ locale, namespace: "students" });
  const headers = [
    t("fields.firstName"),
    t("fields.lastName"),
    t("fields.nameAr"),
    t("filters.country"),
    t("filters.studyPath"),
    t("filters.level"),
    t("filters.field"),
    t("filters.assignedTo"),
    t("fields.registeredOn"),
    t("filters.fileStatus"),
    t("fields.passportNumber"),
    t("fields.passportExpiry"),
    t("fields.phone"),
    t("fields.email"),
    t("fields.applicationEmail"),
  ];
  const countryCol = locale === "fr" ? "country_name_fr" : locale === "ar" ? "country_name_ar" : "country_name_en";
  const levelCol = locale === "fr" ? "level_name_fr" : locale === "ar" ? "level_name_ar" : "level_name_en";
  const fieldCol = locale === "fr" ? "field_name_fr" : locale === "ar" ? "field_name_ar" : "field_name_en";

  const csvRows = rows.map((r) => [
    r.first_name, r.last_name, r.name_ar ?? "", r[countryCol],
    t(`studyPath.${r.study_path === "training_center" || r.study_path === "both" ? r.study_path : "university"}`),
    r[levelCol],
    r[fieldCol] ?? "", r.assigned_to_name ?? "", r.registered_on,
    t(`filters.fileStatusValues.${r.status}`), r.masked_passport ?? "",
    r.passport_expiry ?? "", r.phone ?? "", r.email ?? "", r.application_email ?? "",
  ]);
  return buildCsvDocument(headers, csvRows);
}

export async function generateStudentsCsvExport(
  locale: AppLocale,
  filters: StudentsFilterState,
): Promise<{ csv: string; filename: string }> {
  const session = await requireAdmin({ mode: "api", locale });
  const [countriesRes, levelsRes] = await fetchStudentsSearchBundle(session.supabase);
  const col = locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
  const { countryId, levelId } = resolveExportIds(filters, countriesRes.data ?? [], levelsRes.data ?? [], col);

  const rpc = session.supabase.rpc.bind(session.supabase) as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: ExportRow[] | null; error: { message: string } | null }>;
  const { data, error } = await rpc("export_students_csv", {
    p_tab: filters.tab, p_country_id: countryId, p_year: filters.year, p_month: filters.month,
    p_level_id: levelId, p_status: filters.status, p_assigned_to: filters.assignedTo,
    p_university_id: filters.universityId, p_field_id: filters.fieldId, p_app_status: filters.appStatus,
    p_owed_only: filters.owedOnly, p_owed_days: filters.owedDays, p_has_visa: parseBool(filters.hasVisa),
    p_visa_status: filters.visaStatus, p_has_scholarship: parseBool(filters.hasScholarship),
    p_scholarship_id: filters.scholarshipId, p_missing_docs: Boolean(filters.missingDocs),
    p_passport_expiring: Boolean(filters.passportExpiring), p_study_path: filters.studyPath, p_q: filters.q,
  });

  if (error) throw new Error(`Students CSV export failed: ${error.message}`);
  const rows = data ?? [];
  const csv = await formatStudentsCsvString(locale, rows);

  await session.supabase.rpc("log_activity", {
    p_action: "export",
    p_entity: "students",
    p_details: { row_count: rows.length, locale, filters: toSafeFilterAudit(filters) },
  });

  return { csv, filename: `students-${getTodayInTunis()}.csv` };
}
