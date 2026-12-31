import "server-only";
import { requireSuperAdmin } from "@/lib/auth/super-admin";
import type { AppLocale } from "@/i18n/routing";
import {
  buildMonthlyTrend,
  buildTopNamedCounts,
  computeFinanceByCurrency,
  countByKey,
  mapActivityRows,
  pickLocalizedName,
  summarizeUploads,
  toSortedDistribution,
  type LocalizedRef,
} from "./analytics-helpers";
import type { SuperAdminAgencyDetailData } from "./types";

const STUDENT_STATUS_ORDER = ["open", "completed", "archived"] as const;
const APP_STATUS_ORDER = ["accepted", "submitted", "preparing", "refused", "withdrawn"] as const;

type SaClient = Awaited<ReturnType<typeof requireSuperAdmin>>["supabase"];
type UploadedFileMeta = { student_id: string; uploaded_by_student_id: string | null };

async function fetchAgencyChildRows(supabase: SaClient, stuIds: string[]) {
  if (stuIds.length === 0) {
    return { apps: [], sFiles: [], fees: [], payments: [], portalCount: 0, docFiles: [] as UploadedFileMeta[] };
  }
  const [appsRes, filesRes, feesRes, payRes, portalRes, docFilesRes] = await Promise.all([
    supabase.from("applications").select("student_id, status").in("student_id", stuIds),
    supabase.from("student_files").select("student_id, kind").in("student_id", stuIds),
    supabase.from("application_fees").select("amount, currency").in("student_id", stuIds),
    supabase.from("student_payments").select("amount, currency").in("student_id", stuIds),
    supabase.from("student_accounts").select("student_id").in("student_id", stuIds),
    supabase.from("document_files").select("student_id, uploaded_by_student_id").in("student_id", stuIds),
  ]);
  return {
    apps: appsRes.data ?? [],
    sFiles: filesRes.data ?? [],
    fees: feesRes.data ?? [],
    payments: payRes.data ?? [],
    portalCount: (portalRes.data ?? []).length,
    docFiles: (docFilesRes.data ?? []) as unknown as UploadedFileMeta[],
  };
}

function buildAgencyKpis(input: {
  students: ReadonlyArray<{ status: string }>;
  apps: ReadonlyArray<{ status: string }>;
  sFiles: ReadonlyArray<{ kind: string }>;
  portalCount: number;
  docFiles: ReadonlyArray<UploadedFileMeta>;
}) {
  const uploads = summarizeUploads(input.docFiles);
  const completedStudents = input.students.filter((s) => s.status === "completed").length;
  return {
    studentsTotal: input.students.length,
    completedStudents,
    applicationsTotal: input.apps.length,
    acceptedApplications: input.apps.filter((a) => a.status === "accepted").length,
    visaFiles: input.sFiles.filter((f) => f.kind === "visa").length,
    scholarshipFiles: input.sFiles.filter((f) => f.kind === "scholarship").length,
    portalAccounts: input.portalCount,
    completionRate: input.students.length > 0 ? Math.round((completedStudents / input.students.length) * 100) : 0,
    totalUploads: uploads.totalFiles,
    studentUploads: uploads.studentUploads,
  };
}

export async function getSuperAdminAgencyAnalytics(
  locale: AppLocale,
  agencyId: string,
): Promise<SuperAdminAgencyDetailData | null> {
  const { supabase } = await requireSuperAdmin({ locale });
  const [agRes, profRes, stuRes, countriesRes, levelsRes, actRes] = await Promise.all([
    supabase.from("agencies").select("id, slug, name, saas_name, primary_color, default_locale, is_active, onboarding_completed, created_at").eq("id", agencyId).maybeSingle(),
    supabase.from("profiles").select("id, full_name, role, is_active").eq("agency_id", agencyId).order("role", { ascending: true }).order("full_name", { ascending: true }),
    supabase.from("students").select("id, first_name, last_name, status, assigned_to, country_id, level_id, registered_on").eq("agency_id", agencyId).order("registered_on", { ascending: false }).limit(200),
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("levels").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("activity_log").select("id, actor_id, agency_id, action, entity, created_at").eq("agency_id", agencyId).order("created_at", { ascending: false }).limit(12),
  ]);
  if (!agRes.data) return null;

  const profiles = profRes.data ?? [];
  const students = stuRes.data ?? [];
  const children = await fetchAgencyChildRows(supabase, students.map((s) => s.id));
  const profMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  const countryMap = new Map(((countriesRes.data ?? []) as LocalizedRef[]).map((c) => [c.id, c]));
  const levelMap = new Map(((levelsRes.data ?? []) as LocalizedRef[]).map((l) => [l.id, l]));
  const agMap = new Map([[agRes.data.id, { name: agRes.data.name, primary_color: agRes.data.primary_color }]]);
  const appsByStudent = countByKey(children.apps.map((a) => a.student_id));
  const stuByStaff = countByKey(students.map((s) => s.assigned_to).filter(Boolean) as string[]);

  return {
    agency: agRes.data,
    kpis: buildAgencyKpis({ students, ...children }),
    registrationsTrend: buildMonthlyTrend(students.map((s) => s.registered_on), locale),
    studentsByStatus: toSortedDistribution(countByKey(students.map((s) => s.status)), STUDENT_STATUS_ORDER),
    applicationsByStatus: toSortedDistribution(countByKey(children.apps.map((a) => a.status)), APP_STATUS_ORDER),
    topCountries: buildTopNamedCounts(students.map((s) => s.country_id), countryMap, locale, 6),
    financeByCurrency: computeFinanceByCurrency(children.fees, children.payments),
    recentActivity: mapActivityRows(actRes.data ?? [], profMap, agMap),
    directors: profiles.filter((p) => p.role === "admin").map((d) => ({ ...d, assignedStudentsCount: stuByStaff.get(d.id) ?? 0 })),
    employees: profiles.filter((p) => p.role === "employee").map((e) => ({ ...e, assignedStudentsCount: stuByStaff.get(e.id) ?? 0 })),
    students: students.map((s) => ({
      ...s,
      assignedToName: s.assigned_to ? (profMap.get(s.assigned_to) ?? null) : null,
      countryCode: countryMap.get(s.country_id)?.code ?? null,
      countryName: pickLocalizedName(countryMap.get(s.country_id), locale),
      levelName: pickLocalizedName(levelMap.get(s.level_id), locale),
      applicationsCount: appsByStudent.get(s.id) ?? 0,
    })),
  };
}
