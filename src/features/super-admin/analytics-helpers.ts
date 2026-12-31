import { computeStudentFinanceTotals } from "@/features/applications";
import type { AppLocale } from "@/i18n/routing";
import type {
  SuperAdminAgencySummary,
  SuperAdminAiSummary,
  SuperAdminCountDatum,
  SuperAdminCurrencySummary,
  SuperAdminSeriesPoint,
  SuperAdminUploadsSummary,
} from "./types";

export interface LocalizedRef {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
}

export function pickLocalizedName(ref: LocalizedRef | undefined, locale: AppLocale): string | null {
  if (!ref) return null;
  if (locale === "ar") return ref.name_ar || ref.name_en || ref.name_fr;
  if (locale === "en") return ref.name_en || ref.name_fr || ref.name_ar;
  return ref.name_fr || ref.name_en || ref.name_ar;
}

export function buildLast12MonthBuckets(locale: AppLocale): Array<{ key: string; label: string }> {
  const now = new Date();
  const intlLocale = locale === "ar" ? "ar-TN" : locale === "fr" ? "fr-FR" : "en-GB";
  const fmt = new Intl.DateTimeFormat(intlLocale, { month: "short", year: "2-digit", timeZone: "UTC" });
  const buckets: Array<{ key: string; label: string }> = [];
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.push({ key, label: fmt.format(d) });
  }
  return buckets;
}

export function buildMonthlyTrend(dates: ReadonlyArray<string | null | undefined>, locale: AppLocale): SuperAdminSeriesPoint[] {
  const buckets = buildLast12MonthBuckets(locale);
  const counts = new Map<string, number>();
  for (const raw of dates) {
    if (!raw) continue;
    const key = raw.slice(0, 7);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return buckets.map((b) => ({ id: b.key, label: b.label, value: counts.get(b.key) ?? 0 }));
}

export function countByKey(items: ReadonlyArray<string>): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) {
    map.set(item, (map.get(item) ?? 0) + 1);
  }
  return map;
}

export function toSortedDistribution(counts: Map<string, number>, order?: ReadonlyArray<string>): SuperAdminCountDatum[] {
  if (order) {
    return order
      .map((id) => ({ id, label: id, value: counts.get(id) ?? 0 }))
      .filter((d) => d.value > 0);
  }
  return Array.from(counts.entries())
    .map(([id, value]) => ({ id, label: id, value }))
    .sort((a, b) => b.value - a.value);
}

export function buildTopNamedCounts(
  ids: ReadonlyArray<string>,
  lookup: Map<string, LocalizedRef>,
  locale: AppLocale,
  limit = 8,
): SuperAdminCountDatum[] {
  const map = countByKey(ids);
  return Array.from(map.entries())
    .map(([id, value]) => ({
      id,
      label: pickLocalizedName(lookup.get(id), locale) ?? "—",
      value,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

export function computeFinanceByCurrency(
  fees: ReadonlyArray<{ amount: number; currency: string }>,
  payments: ReadonlyArray<{ amount: number; currency: string }>,
): SuperAdminCurrencySummary[] {
  return computeStudentFinanceTotals(fees, payments);
}

export function summarizeUploads(files: ReadonlyArray<{ uploaded_by_student_id?: string | null }>): SuperAdminUploadsSummary {
  let studentUploads = 0;
  for (const f of files) {
    if (f.uploaded_by_student_id) studentUploads += 1;
  }
  const totalFiles = files.length;
  return { totalFiles, studentUploads, staffUploads: Math.max(0, totalFiles - studentUploads) };
}

export function summarizeAiUsage(
  rows: ReadonlyArray<{ input_tokens: number; output_tokens: number; cost_usd: number | string; off_topic: boolean }>,
): SuperAdminAiSummary {
  let inputTokens = 0;
  let outputTokens = 0;
  let costUsd = 0;
  let offTopicCount = 0;
  for (const r of rows) {
    inputTokens += r.input_tokens ?? 0;
    outputTokens += r.output_tokens ?? 0;
    costUsd += Number(r.cost_usd ?? 0);
    if (r.off_topic) offTopicCount += 1;
  }
  return { calls: rows.length, inputTokens, outputTokens, costUsd, offTopicCount };
}

interface RawAgencyRow {
  id: string;
  slug: string;
  name: string;
  saas_name: string;
  primary_color: string;
  default_locale: string;
  is_active: boolean;
  onboarding_completed: boolean;
  created_at: string;
}

export interface AgencyRollupMaps {
  dirByAgency: Map<string, number>;
  empByAgency: Map<string, number>;
  stuByAgency: Map<string, number>;
  completedStuByAgency: Map<string, number>;
  appByAgency: Map<string, number>;
  acceptedAppByAgency: Map<string, number>;
  visaByAgency: Map<string, number>;
  scholarshipByAgency: Map<string, number>;
  portalByAgency: Map<string, number>;
}

export function buildAgencySummaries(agencies: RawAgencyRow[], m: AgencyRollupMaps): SuperAdminAgencySummary[] {
  return agencies.map((a) => {
    const studentsCount = m.stuByAgency.get(a.id) ?? 0;
    const completedStudentsCount = m.completedStuByAgency.get(a.id) ?? 0;
    const completionRate = studentsCount > 0 ? Math.round((completedStudentsCount / studentsCount) * 100) : 0;
    return {
      id: a.id,
      slug: a.slug,
      name: a.name,
      saasName: a.saas_name,
      primaryColor: a.primary_color,
      defaultLocale: a.default_locale,
      isActive: a.is_active,
      onboardingCompleted: a.onboarding_completed,
      createdAt: a.created_at,
      directorsCount: m.dirByAgency.get(a.id) ?? 0,
      employeesCount: m.empByAgency.get(a.id) ?? 0,
      studentsCount,
      completedStudentsCount,
      applicationsCount: m.appByAgency.get(a.id) ?? 0,
      acceptedApplicationsCount: m.acceptedAppByAgency.get(a.id) ?? 0,
      visaFilesCount: m.visaByAgency.get(a.id) ?? 0,
      scholarshipFilesCount: m.scholarshipByAgency.get(a.id) ?? 0,
      portalAccountsCount: m.portalByAgency.get(a.id) ?? 0,
      completionRate,
    };
  });
}

export function mapActivityRows(
  logs: ReadonlyArray<{ id: string; actor_id: string | null; agency_id: string; action: string; entity: string; created_at: string }>,
  profMap: Map<string, string>,
  agMap: Map<string, { name: string; primary_color: string }>,
) {
  return logs.map((l) => {
    const ag = agMap.get(l.agency_id);
    return {
      id: l.id,
      action: l.action,
      entity: l.entity,
      actorName: l.actor_id ? (profMap.get(l.actor_id) ?? null) : null,
      agencyId: l.agency_id,
      agencyName: ag?.name ?? "—",
      agencyColor: ag?.primary_color ?? "#1d4ed8",
      createdAt: l.created_at,
    };
  });
}
