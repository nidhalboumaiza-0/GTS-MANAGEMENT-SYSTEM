import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { signStudentPhotoUrls } from "@/lib/supabase/photo-urls";
import type {
  AdminDashboardData,
  DashboardApplicationKindCount,
  DashboardApplicationMonthCount,
  DashboardApplicationStatusCount,
  DashboardBundle,
  DashboardEmployeeCount,
  DashboardFeeMonthCurrency,
  DashboardKpiMetrics,
  DashboardMonthCount,
  DashboardNeedsAttention,
  DashboardOwedCurrency,
  DashboardScholarshipCount,
  DashboardStudyPathCount,
  DashboardTotals,
  DashboardTrainingCentreCount,
  DashboardUniversityCount,
  EmployeeDashboardData,
} from "./types";

interface LocalizedRow {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  count: number;
}

interface LocalizedFieldRow {
  field_id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  students_count: number;
  applications_count: number;
}

interface RawAdminRpcPayload {
  totals: DashboardTotals;
  kpi?: DashboardKpiMetrics;
  recent_months?: DashboardMonthCount[];
  warning_months: number;
  needs_attention: DashboardNeedsAttention;
  by_country?: LocalizedRow[];
  by_level?: LocalizedRow[];
  by_study_path?: DashboardStudyPathCount[];
  by_month?: DashboardMonthCount[];
  by_employee?: DashboardEmployeeCount[];
  applications?: {
    by_status?: DashboardApplicationStatusCount[];
    by_kind?: DashboardApplicationKindCount[];
    by_university?: DashboardUniversityCount[];
    by_training_centre?: DashboardTrainingCentreCount[];
    by_month?: DashboardApplicationMonthCount[];
    most_used_fields?: LocalizedFieldRow[];
    fees_paid_by_month?: DashboardFeeMonthCurrency[];
    owed_by_currency?: DashboardOwedCurrency[];
  };
  scholarships?: DashboardScholarshipCount[];
}

function localeNameCol(locale: AppLocale) {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

function mapApplicationsPayload(
  apps: RawAdminRpcPayload["applications"],
  col: "name_fr" | "name_en" | "name_ar",
): AdminDashboardData["applications"] {
  const safe = apps ?? {};
  return {
    by_status: safe.by_status ?? [],
    by_kind: safe.by_kind ?? [],
    by_university: safe.by_university ?? [],
    by_training_centre: safe.by_training_centre ?? [],
    by_month: safe.by_month ?? [],
    most_used_fields: (safe.most_used_fields ?? []).map((f) => ({
      field_id: f.field_id,
      code: f.code,
      name: f[col],
      students_count: f.students_count,
      applications_count: f.applications_count,
    })),
    fees_paid_by_month: safe.fees_paid_by_month ?? [],
    owed_by_currency: safe.owed_by_currency ?? [],
  };
}

function mapAdminPayload(raw: RawAdminRpcPayload, locale: AppLocale): AdminDashboardData {
  const col = localeNameCol(locale);
  return {
    totals: raw.totals,
    kpi: raw.kpi,
    recent_months: raw.recent_months,
    warning_months: raw.warning_months ?? 6,
    needs_attention: raw.needs_attention,
    by_country: (raw.by_country ?? []).map((r) => ({ id: r.id, code: r.code, name: r[col], count: r.count })),
    by_level: (raw.by_level ?? []).map((r) => ({ id: r.id, code: r.code, name: r[col], count: r.count })),
    by_study_path: raw.by_study_path ?? [],
    by_month: raw.by_month ?? [],
    by_employee: raw.by_employee ?? [],
    applications: mapApplicationsPayload(raw.applications, col),
    scholarships: raw.scholarships ?? [],
  };
}

function attachPhotoUrlsToRow<T extends { photo_path?: string | null; photo_url?: string | null }>(
  rows: T[],
  urlMap: Map<string, string>,
): T[] {
  return rows.map((row) => ({
    ...row,
    photo_url: row.photo_path ? (urlMap.get(row.photo_path) ?? null) : null,
  }));
}

async function hydrateAttentionPhotos(
  supabase: StaffSession["supabase"],
  attention: DashboardNeedsAttention,
): Promise<DashboardNeedsAttention> {
  const paths = [
    ...attention.missing_docs.map((r) => r.photo_path),
    ...attention.expiring_passports.map((r) => r.photo_path),
    ...attention.unready_visas.map((r) => r.photo_path),
    ...attention.overdue_fees.map((r) => r.photo_path),
  ];
  const urlMap = await signStudentPhotoUrls(supabase, paths);
  return {
    ...attention,
    missing_docs: attachPhotoUrlsToRow(attention.missing_docs, urlMap),
    expiring_passports: attachPhotoUrlsToRow(attention.expiring_passports, urlMap),
    unready_visas: attachPhotoUrlsToRow(attention.unready_visas, urlMap),
    overdue_fees: attachPhotoUrlsToRow(attention.overdue_fees, urlMap),
  };
}

export async function getDashboardBundle(locale: AppLocale): Promise<DashboardBundle> {
  const session = await requireUser({ locale });

  if (session.profile.role === "admin") {
    const { data, error } = await session.supabase.rpc("get_admin_dashboard_data");
    if (error || !data) throw new Error(`Failed loading admin dashboard: ${error?.message ?? "No data"}`);
    const mapped = mapAdminPayload(data as unknown as RawAdminRpcPayload, locale);
    mapped.needs_attention = await hydrateAttentionPhotos(session.supabase, mapped.needs_attention);
    return { role: "admin", data: mapped };
  }

  const { data, error } = await session.supabase.rpc("get_employee_dashboard_data");
  if (error || !data) throw new Error(`Failed loading employee dashboard: ${error?.message ?? "No data"}`);
  const empData = data as unknown as EmployeeDashboardData;
  empData.needs_attention = await hydrateAttentionPhotos(session.supabase, empData.needs_attention);
  return { role: "employee", data: empData };
}
