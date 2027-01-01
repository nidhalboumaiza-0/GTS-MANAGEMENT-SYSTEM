import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { TRAINING_CENTER_KIND } from "./catalog-kinds";
import { normalizeUniversitySearchText } from "./schemas";
import {
  fetchAllPaged,
  fetchCatalogReferences,
  hydrateUniversityListItems,
  type CatalogReferenceBundle,
  type RawUnivRow,
} from "./queries-helpers";
import type {
  CountryExplorerResult,
  SpecialtyCountryGroup,
  SpecialtySummaryItem,
  UniversityCountrySummary,
  UniversityListFilters,
  UniversityListItem,
} from "./types";

const COUNTRY_PAGE_SIZE = 24;

function assembleCountrySummaries(
  refs: CatalogReferenceBundle,
  univRows: Array<{ id: string; country_id: string; offers_doctorate: boolean }>,
  fieldLinks: Array<{ university_id: string; study_field_id: string }>,
): UniversityCountrySummary[] {
  const univCountryMap = new Map(univRows.map((u) => [u.id, u.country_id]));
  const counts = new Map<string, { total: number; doc: number; fieldFreq: Map<string, number> }>();
  for (const c of refs.countries) counts.set(c.id, { total: 0, doc: 0, fieldFreq: new Map() });
  for (const u of univRows) {
    const entry = counts.get(u.country_id);
    if (!entry) continue;
    entry.total += 1;
    if (u.offers_doctorate) entry.doc += 1;
  }
  for (const link of fieldLinks) {
    const cid = univCountryMap.get(link.university_id);
    const freq = cid ? counts.get(cid)?.fieldFreq : undefined;
    if (freq) freq.set(link.study_field_id, (freq.get(link.study_field_id) ?? 0) + 1);
  }
  return refs.countries.map((c) => {
    const entry = counts.get(c.id);
    const topFields = [...(entry?.fieldFreq.entries() ?? [])]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([fid, count]) => ({ id: fid, code: refs.fieldById.get(fid)?.code ?? "", name: refs.fieldById.get(fid)?.name ?? "", count }))
      .filter((f) => f.name.length > 0);
    return { id: c.id, code: c.code, name: c.name, universityCount: entry?.total ?? 0, doctorateCount: entry?.doc ?? 0, topFields };
  });
}

export async function getExplorerHome(
  locale: AppLocale,
): Promise<{
  countries: UniversityCountrySummary[];
  openReportCount: number;
  isAdmin: boolean;
}> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const [refs, univRows, fieldLinks, openReports] = await Promise.all([
    fetchCatalogReferences(session.supabase, locale),
    fetchAllPaged((from, to) => session.supabase.from("universities").select("id, country_id, offers_doctorate, is_active").eq("is_active", true).neq("kind", TRAINING_CENTER_KIND).range(from, to)),
    fetchAllPaged((from, to) => session.supabase.from("university_study_fields").select("university_id, study_field_id").range(from, to)),
    isAdmin
      ? session.supabase.from("university_reports").select("id", { count: "exact", head: true }).eq("status", "open")
      : Promise.resolve({ count: 0 }),
  ]);

  return {
    countries: assembleCountrySummaries(refs, univRows, fieldLinks),
    openReportCount: openReports.count ?? 0,
    isAdmin,
  };
}

function intersectSets(current: Set<string> | null, nextIds: string[]): Set<string> {
  const next = new Set(nextIds);
  return current ? new Set([...current].filter((id) => next.has(id))) : next;
}

async function resolveFilteredUniversityIds(
  supabase: StaffSession["supabase"],
  refs: CatalogReferenceBundle,
  filters: UniversityListFilters,
): Promise<string[] | null> {
  let matched: Set<string> | null = null;
  if (filters.levelCode) {
    const lv = refs.levels.find((l) => l.code === filters.levelCode);
    if (!lv) return [];
    const rows = await fetchAllPaged((from, to) => supabase.from("university_levels").select("university_id").eq("level_id", lv.id).range(from, to));
    matched = intersectSets(matched, rows.map((r) => r.university_id));
  }
  if (filters.fieldCode) {
    const fld = refs.fields.find((f) => f.code === filters.fieldCode);
    if (!fld) return [];
    const rows = await fetchAllPaged((from, to) => supabase.from("university_study_fields").select("university_id").eq("study_field_id", fld.id).range(from, to));
    matched = intersectSets(matched, rows.map((r) => r.university_id));
  }
  if (filters.usedOnly) {
    const appRows = await fetchAllPaged((from, to) => supabase.from("applications").select("university_id").range(from, to));
    matched = intersectSets(matched, appRows.map((r) => r.university_id));
  }
  return matched ? [...matched] : null;
}

function buildFilteredCountryQuery(
  supabase: StaffSession["supabase"],
  countryId: string,
  filters: UniversityListFilters,
  idFilter: string[] | null,
  includeInactive: boolean,
) {
  let q = supabase
    .from("universities")
    .select(
      "id, kind, name, country_id, city, region, website_url, application_url, accepts_tunisian, offers_doctorate, teaching_languages, is_active",
      { count: "exact" },
    )
    .eq("country_id", countryId)
    .neq("kind", TRAINING_CENTER_KIND);
  if (!includeInactive) q = q.eq("is_active", true);
  if (idFilter) q = q.in("id", idFilter);
  if (filters.doctorate === "yes") q = q.eq("offers_doctorate", true);
  if (filters.doctorate === "no") q = q.eq("offers_doctorate", false);
  if (filters.teachingLang) q = q.contains("teaching_languages", [filters.teachingLang]);
  if (filters.cityOrRegion) {
    const safeLoc = filters.cityOrRegion.replace(/[,()]/g, "");
    q = q.or(`city.eq.${safeLoc},region.eq.${safeLoc}`);
  }
  if (filters.q?.trim()) q = q.ilike("search_text", `%${normalizeUniversitySearchText(filters.q)}%`);
  if (filters.sort === "name_desc") return q.order("name", { ascending: false });
  if (filters.sort === "city_asc") return q.order("city", { ascending: true, nullsFirst: false }).order("name", { ascending: true });
  return q.order("name", { ascending: true });
}

export async function getCountryUniversities(
  locale: AppLocale,
  filters: UniversityListFilters,
): Promise<CountryExplorerResult | null> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const refs = await fetchCatalogReferences(session.supabase, locale);
  const country = refs.countries.find((c) => c.code.toLowerCase() === filters.countryCode.toLowerCase());
  if (!country) return null;

  const [idFilter, locRows] = await Promise.all([
    resolveFilteredUniversityIds(session.supabase, refs, filters),
    session.supabase.from("universities").select("city, region").eq("country_id", country.id).eq("is_active", true).neq("kind", TRAINING_CENTER_KIND),
  ]);
  const locSet = new Set<string>();
  for (const r of locRows.data ?? []) { if (r.city) locSet.add(r.city); if (r.region) locSet.add(r.region); }
  const cityRegionOptions = [...locSet].sort((a, b) => a.localeCompare(b));
  const page = Math.max(1, filters.page ?? 1);
  if (idFilter && idFilter.length === 0) {
    return { country, items: [], totalCount: 0, page, pageSize: COUNTRY_PAGE_SIZE, totalPages: 1, levels: refs.levels, fields: refs.fields, cityRegionOptions, isAdmin };
  }

  const query = buildFilteredCountryQuery(session.supabase, country.id, filters, idFilter, isAdmin && Boolean(filters.showInactive));
  const { data: rows, count } = await query.range((page - 1) * COUNTRY_PAGE_SIZE, page * COUNTRY_PAGE_SIZE - 1);
  const items = await hydrateUniversityListItems(session.supabase, session.user.id, (rows ?? []) as RawUnivRow[], refs);
  const totalCount = count ?? items.length;
  return { country, items, totalCount, page, pageSize: COUNTRY_PAGE_SIZE, totalPages: Math.max(1, Math.ceil(totalCount / COUNTRY_PAGE_SIZE)), levels: refs.levels, fields: refs.fields, cityRegionOptions, isAdmin };
}

export async function getStudyFieldsIndex(locale: AppLocale): Promise<SpecialtySummaryItem[]> {
  const session = await requireUser({ locale });
  const [refs, links, activeUnivs] = await Promise.all([
    fetchCatalogReferences(session.supabase, locale),
    fetchAllPaged((from, to) => session.supabase.from("university_study_fields").select("university_id, study_field_id").range(from, to)),
    fetchAllPaged((from, to) => session.supabase.from("universities").select("id").eq("is_active", true).neq("kind", TRAINING_CENTER_KIND).range(from, to)),
  ]);
  const activeSet = new Set(activeUnivs.map((u) => u.id));
  const counts = new Map<string, number>();
  for (const l of links) if (activeSet.has(l.university_id)) counts.set(l.study_field_id, (counts.get(l.study_field_id) ?? 0) + 1);
  return refs.fields.map((f) => ({ id: f.id, code: f.code, name: f.name, universityCount: counts.get(f.id) ?? 0 }));
}

export async function getSpecialtyCatalog(
  locale: AppLocale,
  fieldCode: string,
): Promise<{ field: { id: string; code: string; name: string }; groups: SpecialtyCountryGroup[]; totalCount: number } | null> {
  const session = await requireUser({ locale });
  const refs = await fetchCatalogReferences(session.supabase, locale);
  const field = refs.fields.find((f) => f.code === fieldCode);
  if (!field) return null;

  const links = await fetchAllPaged((from, to) => session.supabase.from("university_study_fields").select("university_id").eq("study_field_id", field.id).range(from, to));
  const ids = links.map((l) => l.university_id);
  if (ids.length === 0) return { field, groups: [], totalCount: 0 };

  const rows = await fetchAllPaged((from, to) => session.supabase.from("universities").select("id, kind, name, country_id, city, region, website_url, application_url, accepts_tunisian, offers_doctorate, teaching_languages, is_active").eq("is_active", true).neq("kind", TRAINING_CENTER_KIND).in("id", ids).order("name", { ascending: true }).range(from, to));
  const items = await hydrateUniversityListItems(session.supabase, session.user.id, rows as RawUnivRow[], refs);
  const byCountry = new Map<string, UniversityListItem[]>();
  for (const item of items) {
    const list = byCountry.get(item.countryId) ?? [];
    list.push(item);
    byCountry.set(item.countryId, list);
  }
  const groups = refs.countries
    .map((c) => ({ countryId: c.id, countryCode: c.code, countryName: c.name, universities: byCountry.get(c.id) ?? [] }))
    .filter((g) => g.universities.length > 0);
  return { field, groups, totalCount: items.length };
}
