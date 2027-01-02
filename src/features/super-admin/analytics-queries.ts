import "server-only";
import { requireSuperAdmin } from "@/lib/auth/super-admin";
import { TRAINING_CENTER_KIND } from "@/features/universities";
import type { AppLocale } from "@/i18n/routing";
import {
  buildAgencySummaries,
  buildMonthlyTrend,
  buildTopNamedCounts,
  computeFinanceByCurrency,
  countByKey,
  mapActivityRows,
  summarizeAiUsage,
  summarizeUploads,
  toSortedDistribution,
  type LocalizedRef,
} from "./analytics-helpers";
import type { SuperAdminPlatformAnalytics } from "./types";

const STUDENT_STATUS_ORDER = ["open", "completed", "archived"] as const;
const APP_STATUS_ORDER = ["accepted", "submitted", "preparing", "refused", "withdrawn"] as const;
const FILE_KIND_ORDER = ["application", "visa", "scholarship"] as const;
const DOC_STATUS_ORDER = ["validated", "received", "translated", "to_translate", "missing", "rejected"] as const;

type SaClient = Awaited<ReturnType<typeof requireSuperAdmin>>["supabase"];
type UploadedFileMeta = { student_id: string; uploaded_by_student_id: string | null };

function incrementMap(map: Map<string, number>, key: string | null | undefined) {
  if (!key) return;
  map.set(key, (map.get(key) ?? 0) + 1);
}

function buildRollups(input: {
  profiles: ReadonlyArray<{ agency_id: string; role: "admin" | "employee" }>;
  students: ReadonlyArray<{ id: string; agency_id: string; status: string }>;
  applications: ReadonlyArray<{ student_id: string; status: string }>;
  studentFiles: ReadonlyArray<{ student_id: string; kind: string }>;
  portalAccounts: ReadonlyArray<{ student_id: string }>;
}) {
  const studentAgency = new Map(input.students.map((s) => [s.id, s.agency_id]));
  const dirByAgency = new Map<string, number>();
  const empByAgency = new Map<string, number>();
  const stuByAgency = new Map<string, number>();
  const completedStuByAgency = new Map<string, number>();
  const appByAgency = new Map<string, number>();
  const acceptedAppByAgency = new Map<string, number>();
  const visaByAgency = new Map<string, number>();
  const scholarshipByAgency = new Map<string, number>();
  const portalByAgency = new Map<string, number>();

  for (const p of input.profiles) incrementMap(p.role === "admin" ? dirByAgency : empByAgency, p.agency_id);
  for (const s of input.students) {
    incrementMap(stuByAgency, s.agency_id);
    if (s.status === "completed") incrementMap(completedStuByAgency, s.agency_id);
  }
  for (const a of input.applications) {
    const agId = studentAgency.get(a.student_id);
    incrementMap(appByAgency, agId);
    if (a.status === "accepted") incrementMap(acceptedAppByAgency, agId);
  }
  for (const f of input.studentFiles) {
    const agId = studentAgency.get(f.student_id);
    if (f.kind === "visa") incrementMap(visaByAgency, agId);
    if (f.kind === "scholarship") incrementMap(scholarshipByAgency, agId);
  }
  for (const acc of input.portalAccounts) incrementMap(portalByAgency, studentAgency.get(acc.student_id));

  return { dirByAgency, empByAgency, stuByAgency, completedStuByAgency, appByAgency, acceptedAppByAgency, visaByAgency, scholarshipByAgency, portalByAgency };
}

function buildTotals(input: {
  agencies: ReadonlyArray<{ is_active: boolean; onboarding_completed: boolean }>;
  profiles: ReadonlyArray<{ role: "admin" | "employee"; is_active: boolean }>;
  students: ReadonlyArray<{ status: string }>;
  applications: ReadonlyArray<{ status: string }>;
  studentFiles: ReadonlyArray<{ kind: string }>;
  portalAccounts: ReadonlyArray<{ is_active: boolean }>;
}) {
  const dirs = input.profiles.filter((p) => p.role === "admin");
  const emps = input.profiles.filter((p) => p.role === "employee");
  return {
    agencies: input.agencies.length,
    activeAgencies: input.agencies.filter((a) => a.is_active).length,
    pendingOnboardingAgencies: input.agencies.filter((a) => !a.onboarding_completed).length,
    directors: dirs.length,
    activeDirectors: dirs.filter((d) => d.is_active).length,
    employees: emps.length,
    activeEmployees: emps.filter((e) => e.is_active).length,
    students: input.students.length,
    openStudents: input.students.filter((s) => s.status === "open").length,
    completedStudents: input.students.filter((s) => s.status === "completed").length,
    archivedStudents: input.students.filter((s) => s.status === "archived").length,
    applications: input.applications.length,
    acceptedApplications: input.applications.filter((a) => a.status === "accepted").length,
    submittedApplications: input.applications.filter((a) => a.status === "submitted").length,
    preparingApplications: input.applications.filter((a) => a.status === "preparing").length,
    refusedApplications: input.applications.filter((a) => a.status === "refused").length,
    visaFiles: input.studentFiles.filter((f) => f.kind === "visa").length,
    scholarshipFiles: input.studentFiles.filter((f) => f.kind === "scholarship").length,
    portalAccounts: input.portalAccounts.length,
    activePortalAccounts: input.portalAccounts.filter((p) => p.is_active).length,
  };
}

async function fetchCorePlatformRows(supabase: SaClient) {
  const [agenciesRes, profilesRes, studentsRes, appsRes, filesRes, docsRes, docFilesRes, portalRes] = await Promise.all([
    supabase.from("agencies").select("id, slug, name, saas_name, primary_color, default_locale, is_active, onboarding_completed, created_at").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name, agency_id, role, is_active"),
    supabase.from("students").select("id, agency_id, status, country_id, level_id, registered_on"),
    supabase.from("applications").select("id, student_id, status, applied_on"),
    supabase.from("student_files").select("id, student_id, kind"),
    supabase.from("student_documents").select("status"),
    supabase.from("document_files").select("student_id, uploaded_by_student_id"),
    supabase.from("student_accounts").select("student_id, is_active"),
  ]);
  return {
    agencies: agenciesRes.data ?? [],
    profiles: profilesRes.data ?? [],
    students: studentsRes.data ?? [],
    applications: appsRes.data ?? [],
    studentFiles: filesRes.data ?? [],
    docs: docsRes.data ?? [],
    docFiles: (docFilesRes.data ?? []) as unknown as UploadedFileMeta[],
    portalAccounts: portalRes.data ?? [],
  };
}

async function fetchExtraPlatformRows(supabase: SaClient) {
  const [feesRes, paymentsRes, countriesRes, levelsRes, univCountRes, centreCountRes, scholCountRes, visaRuleCountRes, aiRes, activityRes] = await Promise.all([
    supabase.from("application_fees").select("student_id, amount, currency"),
    supabase.from("student_payments").select("student_id, amount, currency"),
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("levels").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("universities").select("id", { count: "exact", head: true }).neq("kind", TRAINING_CENTER_KIND),
    supabase.from("universities").select("id", { count: "exact", head: true }).eq("kind", TRAINING_CENTER_KIND),
    supabase.from("scholarships").select("id", { count: "exact", head: true }),
    supabase.from("visa_requirements").select("id", { count: "exact", head: true }),
    supabase.from("ai_usage").select("input_tokens, output_tokens, cost_usd, off_topic"),
    supabase.from("activity_log").select("id, actor_id, agency_id, action, entity, created_at").order("created_at", { ascending: false }).limit(15),
  ]);
  return {
    fees: feesRes.data ?? [],
    payments: paymentsRes.data ?? [],
    countries: (countriesRes.data ?? []) as LocalizedRef[],
    levels: (levelsRes.data ?? []) as LocalizedRef[],
    universitiesCount: univCountRes.count ?? 0,
    trainingCentresCount: centreCountRes.count ?? 0,
    scholarshipsCount: scholCountRes.count ?? 0,
    visaRulesCount: visaRuleCountRes.count ?? 0,
    aiRows: aiRes.data ?? [],
    activityRows: activityRes.data ?? [],
  };
}

export async function getSuperAdminPlatformAnalytics(locale: AppLocale): Promise<SuperAdminPlatformAnalytics> {
  const { supabase } = await requireSuperAdmin({ locale });
  const [core, extra] = await Promise.all([fetchCorePlatformRows(supabase), fetchExtraPlatformRows(supabase)]);

  const agencies = buildAgencySummaries(core.agencies, buildRollups(core));
  const countryMap = new Map(extra.countries.map((c) => [c.id, c]));
  const levelMap = new Map(extra.levels.map((l) => [l.id, l]));
  const profMap = new Map(core.profiles.map((p) => [p.id, p.full_name]));
  const agMap = new Map(core.agencies.map((a) => [a.id, { name: a.name, primary_color: a.primary_color }]));

  const studentsByAgency = [...agencies]
    .sort((a, b) => b.studentsCount - a.studentsCount)
    .slice(0, 8)
    .map((a) => ({ id: a.id, label: a.name, value: a.studentsCount, href: `/super-admin/agencies/${a.id}` }));

  return {
    totals: buildTotals(core),
    agencies,
    registrationsTrend: buildMonthlyTrend(core.students.map((s) => s.registered_on), locale),
    applicationsTrend: buildMonthlyTrend(core.applications.map((a) => a.applied_on), locale),
    studentsByAgency,
    studentsByStatus: toSortedDistribution(countByKey(core.students.map((s) => s.status)), STUDENT_STATUS_ORDER),
    applicationsByStatus: toSortedDistribution(countByKey(core.applications.map((a) => a.status)), APP_STATUS_ORDER),
    topCountries: buildTopNamedCounts(core.students.map((s) => s.country_id), countryMap, locale, 8),
    studentsByLevel: buildTopNamedCounts(core.students.map((s) => s.level_id), levelMap, locale, 8),
    filesByKind: toSortedDistribution(countByKey(core.studentFiles.map((f) => f.kind)), FILE_KIND_ORDER),
    documentsHealth: toSortedDistribution(countByKey(core.docs.map((d) => d.status)), DOC_STATUS_ORDER),
    financeByCurrency: computeFinanceByCurrency(extra.fees, extra.payments),
    uploads: summarizeUploads(core.docFiles),
    catalog: {
      universitiesCount: extra.universitiesCount,
      trainingCentresCount: extra.trainingCentresCount,
      scholarshipsCount: extra.scholarshipsCount,
      visaRulesCount: extra.visaRulesCount,
    },
    ai: summarizeAiUsage(extra.aiRows),
    recentActivity: mapActivityRows(extra.activityRows, profMap, agMap),
  };
}
