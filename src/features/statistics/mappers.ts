import type { AppLocale } from "@/i18n/routing";
import type {
  ApplicationsStatsData,
  DocumentsStatsData,
  OverviewStatsData,
  VisaScholarshipsStatsData,
} from "./types";

interface LocalizedRaw {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  count: number;
}

interface AppCountryRaw {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  total_apps: number;
  accepted_count: number;
  decided_count: number;
}

interface VisaCountryRaw {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  total_count: number;
  open_count: number;
  completed_count: number;
}

interface DomainRaw {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  total_apps: number;
  accepted_count: number;
}

export function pickLocaleCol(locale: AppLocale): "name_fr" | "name_en" | "name_ar" {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

export function mapOverviewPayload(raw: Record<string, unknown>, col: "name_fr" | "name_en" | "name_ar"): OverviewStatsData {
  const byCountry = ((raw.by_country as LocalizedRaw[] | undefined) ?? []).map((r) => ({ id: r.id, code: r.code, name: r[col], count: r.count }));
  const byLevel = ((raw.by_level as LocalizedRaw[] | undefined) ?? []).map((r) => ({ id: r.id, code: r.code, name: r[col], count: r.count }));
  const byField = ((raw.by_field as LocalizedRaw[] | undefined) ?? []).map((r) => ({ id: r.id, code: r.code, name: r[col], count: r.count }));
  return {
    granularity: (raw.granularity as "week" | "month") ?? "week",
    kpi: raw.kpi as OverviewStatsData["kpi"],
    registrations_series: (raw.registrations_series as OverviewStatsData["registrations_series"]) ?? [],
    by_country: byCountry,
    by_level: byLevel,
    by_field: byField,
    by_study_path: (raw.by_study_path as OverviewStatsData["by_study_path"]) ?? [],
    funnel: raw.funnel as OverviewStatsData["funnel"],
  };
}

export function mapApplicationsPayload(raw: Record<string, unknown>, col: "name_fr" | "name_en" | "name_ar"): ApplicationsStatsData {
  return {
    summary: raw.summary as ApplicationsStatsData["summary"],
    by_kind: (raw.by_kind as ApplicationsStatsData["by_kind"]) ?? [],
    by_country: ((raw.by_country as AppCountryRaw[] | undefined) ?? []).map((r) => ({
      id: r.id, code: r.code, name: r[col], total_apps: r.total_apps, accepted_count: r.accepted_count, decided_count: r.decided_count,
    })),
    top_universities: (raw.top_universities as ApplicationsStatsData["top_universities"]) ?? [],
    top_centres: (raw.top_centres as ApplicationsStatsData["top_centres"]) ?? [],
    top_domains: ((raw.top_domains as DomainRaw[] | undefined) ?? []).map((r) => ({
      id: r.id, code: r.code, name: r[col], total_apps: r.total_apps, accepted_count: r.accepted_count,
    })),
    by_month: (raw.by_month as ApplicationsStatsData["by_month"]) ?? [],
  };
}

export function mapDocumentsPayload(raw: Record<string, unknown>, col: "name_fr" | "name_en" | "name_ar"): DocumentsStatsData {
  return {
    avg_complete_days: Number(raw.avg_complete_days ?? 0),
    waiting_translation_count: Number(raw.waiting_translation_count ?? 0),
    top_missing: ((raw.top_missing as LocalizedRaw[] | undefined) ?? []).map((r) => ({ id: r.id, code: r.code, name: r[col], count: r.count })),
    rejected_by_type: ((raw.rejected_by_type as LocalizedRaw[] | undefined) ?? []).map((r) => ({ id: r.id, code: r.code, name: r[col], count: r.count })),
    rejection_reasons: (raw.rejection_reasons as DocumentsStatsData["rejection_reasons"]) ?? [],
  };
}

export function mapVisaScholarshipsPayload(raw: Record<string, unknown>, col: "name_fr" | "name_en" | "name_ar"): VisaScholarshipsStatsData {
  return {
    visa_by_status: (raw.visa_by_status as VisaScholarshipsStatsData["visa_by_status"]) ?? [],
    visa_by_country: ((raw.visa_by_country as VisaCountryRaw[] | undefined) ?? []).map((r) => ({
      id: r.id, code: r.code, name: r[col], total_count: r.total_count, open_count: r.open_count, completed_count: r.completed_count,
    })),
    scholarships: (raw.scholarships as VisaScholarshipsStatsData["scholarships"]) ?? [],
  };
}
