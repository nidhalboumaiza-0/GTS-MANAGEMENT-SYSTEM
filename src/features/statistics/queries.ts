import "server-only";
import { getTodayInTunis } from "@/features/students";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { signStudentPhotoUrls } from "@/lib/supabase/photo-urls";
import {
  mapApplicationsPayload,
  mapDocumentsPayload,
  mapOverviewPayload,
  mapVisaScholarshipsPayload,
  pickLocaleCol,
} from "./mappers";
import { resolveStatisticsPeriod } from "./period";
import type {
  FinanceStatsData,
  StatisticsFilterOptions,
  StatisticsFilterState,
  StatisticsPageBundle,
  TeamStatsData,
} from "./types";

async function fetchFilterOptions(supabase: StaffSession["supabase"], isAdmin: boolean, col: "name_fr" | "name_en" | "name_ar"): Promise<StatisticsFilterOptions> {
  const [countriesRes, levelsRes, staffRes] = await Promise.all([
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }),
    supabase.from("levels").select("id, code, name_fr, name_en, name_ar").eq("is_active", true).order("sort_order", { ascending: true }),
    isAdmin ? supabase.from("profiles").select("id, full_name").order("full_name", { ascending: true }) : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }> }),
  ]);
  return {
    countries: (countriesRes.data ?? []).map((c) => ({ id: c.id, code: c.code, name: c[col] })),
    levels: (levelsRes.data ?? []).map((l) => ({ id: l.id, code: l.code, name: l[col] })),
    staffMembers: (staffRes.data ?? []).map((p) => ({ id: p.id, fullName: p.full_name })),
  };
}

async function hydrateFinancePhotos(supabase: StaffSession["supabase"], raw: FinanceStatsData): Promise<FinanceStatsData> {
  const urlMap = await signStudentPhotoUrls(
    supabase,
    (raw.top_owing ?? []).map((r) => r.photo_path),
  );
  return {
    ...raw,
    top_owing: (raw.top_owing ?? []).map((r) => ({
      ...r,
      photo_url: r.photo_path ? (urlMap.get(r.photo_path) ?? null) : null,
    })),
  };
}

async function assignTabPayload(
  supabase: StaffSession["supabase"],
  base: StatisticsPageBundle,
  payload: Record<string, unknown>,
  col: "name_fr" | "name_en" | "name_ar",
): Promise<StatisticsPageBundle> {
  switch (base.filters.tab) {
    case "overview":
      base.overview = mapOverviewPayload(payload, col);
      break;
    case "applications":
      base.applications = mapApplicationsPayload(payload, col);
      break;
    case "documents":
      base.documents = mapDocumentsPayload(payload, col);
      break;
    case "finance":
      base.finance = await hydrateFinancePhotos(supabase, payload as unknown as FinanceStatsData);
      break;
    case "team":
      base.team = payload as unknown as TeamStatsData;
      break;
    case "visa_scholarships":
      base.visaScholarships = mapVisaScholarshipsPayload(payload, col);
      break;
  }
  return base;
}

export async function getStatisticsPageBundle(
  locale: AppLocale,
  filters: StatisticsFilterState,
): Promise<StatisticsPageBundle> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const col = pickLocaleCol(locale);
  const range = resolveStatisticsPeriod(filters.preset, filters.start, filters.end, getTodayInTunis());
  const filterOptions = await fetchFilterOptions(session.supabase, isAdmin, col);
  const findId = (list: Array<{ id: string; code: string }>, code?: string) => (code ? list.find((x) => x.code === code)?.id : undefined);
  const effectiveTab = !isAdmin && filters.tab === "team" ? "overview" : filters.tab;

  const rpc = session.supabase.rpc.bind(session.supabase) as unknown as (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await rpc("get_statistics_data", {
    p_tab: effectiveTab,
    p_start: range.start,
    p_end: range.end,
    p_prev_start: filters.compare ? range.prevStart : undefined,
    p_prev_end: filters.compare ? range.prevEnd : undefined,
    p_country_id: findId(filterOptions.countries, filters.countryCode),
    p_level_id: findId(filterOptions.levels, filters.levelCode),
    p_assigned_to: isAdmin ? filters.assignedTo : undefined,
    p_institution_kind: filters.institutionKind ?? "all",
  });

  if (error || !data) throw new Error(`Failed loading statistics: ${error?.message ?? "No data"}`);
  const base: StatisticsPageBundle = { isAdmin, filters: { ...filters, tab: effectiveTab }, range, filterOptions };
  return assignTabPayload(session.supabase, base, data as Record<string, unknown>, col);
}
