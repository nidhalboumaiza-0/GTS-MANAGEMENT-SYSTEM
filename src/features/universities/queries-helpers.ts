import "server-only";
import type { AppLocale } from "@/i18n/routing";
import type { StaffSession } from "@/lib/auth";
import type { TeachingLanguage } from "./importer";
import { FORMATION_PRO_LEVEL_CODE } from "./catalog-kinds";
import type {
  UniversityCountryOption,
  UniversityFieldOption,
  UniversityKind,
  UniversityLevelOption,
  UniversityListItem,
} from "./types";

export function localeNameCol(locale: AppLocale) {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

export async function fetchAllPaged<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null }>,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await fetchPage(from, from + 999);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < 1000) break;
  }
  return all;
}

export interface CatalogReferenceBundle {
  countries: UniversityCountryOption[];
  countryById: Map<string, UniversityCountryOption>;
  levels: UniversityLevelOption[];
  levelById: Map<string, UniversityLevelOption>;
  fields: UniversityFieldOption[];
  fieldById: Map<string, UniversityFieldOption>;
}

export async function fetchCatalogReferences(
  supabase: StaffSession["supabase"],
  locale: AppLocale,
): Promise<CatalogReferenceBundle> {
  const col = localeNameCol(locale);
  const [countriesRes, levelsRes, fieldsRes] = await Promise.all([
    supabase
      .from("countries")
      .select("id, code, name_fr, name_en, name_ar")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name_en", { ascending: true }),
    supabase
      .from("levels")
      .select("id, code, name_fr, name_en, name_ar")
      .eq("is_active", true)
      .neq("code", FORMATION_PRO_LEVEL_CODE)
      .order("sort_order", { ascending: true }),
    supabase
      .from("study_fields")
      .select("id, code, name_fr, name_en, name_ar")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name_en", { ascending: true }),
  ]);

  const countries = (countriesRes.data ?? []).map((c) => ({ id: c.id, code: c.code, name: c[col] }));
  const levels = (levelsRes.data ?? []).map((l) => ({ id: l.id, code: l.code, name: l[col] }));
  const fields = (fieldsRes.data ?? []).map((f) => ({ id: f.id, code: f.code, name: f[col] }));
  return {
    countries,
    countryById: new Map(countries.map((c) => [c.id, c])),
    levels,
    levelById: new Map(levels.map((l) => [l.id, l])),
    fields,
    fieldById: new Map(fields.map((f) => [f.id, f])),
  };
}

export interface RawUnivRow {
  id: string;
  kind: string;
  name: string;
  country_id: string;
  city: string | null;
  region: string | null;
  website_url: string | null;
  application_url: string | null;
  accepts_tunisian: boolean;
  offers_doctorate: boolean;
  teaching_languages: string[];
  is_active: boolean;
}

function groupRelationsByUniversity<T>(
  rows: Array<{ university_id: string; id: string }>,
  lookup: Map<string, T>,
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const r of rows) {
    const val = lookup.get(r.id);
    if (!val) continue;
    const list = grouped.get(r.university_id) ?? [];
    list.push(val);
    grouped.set(r.university_id, list);
  }
  return grouped;
}

export async function hydrateUniversityListItems(
  supabase: StaffSession["supabase"],
  userId: string,
  rows: RawUnivRow[],
  refs: CatalogReferenceBundle,
): Promise<UniversityListItem[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [uLevelsRes, uFieldsRes, favsRes] = await Promise.all([
    supabase.from("university_levels").select("university_id, level_id").in("university_id", ids),
    supabase.from("university_study_fields").select("university_id, study_field_id").in("university_id", ids),
    supabase.from("university_favourites").select("university_id").eq("user_id", userId).in("university_id", ids),
  ]);

  const favSet = new Set((favsRes.data ?? []).map((f) => f.university_id));
  const levelsByUniv = groupRelationsByUniversity((uLevelsRes.data ?? []).map((r) => ({ university_id: r.university_id, id: r.level_id })), refs.levelById);
  const fieldsByUniv = groupRelationsByUniversity((uFieldsRes.data ?? []).map((r) => ({ university_id: r.university_id, id: r.study_field_id })), refs.fieldById);

  return rows.map((r) => {
    const country = refs.countryById.get(r.country_id);
    return {
      id: r.id, kind: r.kind as UniversityKind, name: r.name, countryId: r.country_id,
      countryCode: country?.code ?? "", countryName: country?.name ?? "",
      city: r.city, region: r.region, websiteUrl: r.website_url, applicationUrl: r.application_url,
      acceptsTunisian: r.accepts_tunisian, offersDoctorate: r.offers_doctorate,
      teachingLanguages: r.teaching_languages as TeachingLanguage[], isActive: r.is_active,
      isFavourite: favSet.has(r.id), levels: levelsByUniv.get(r.id) ?? [], fields: fieldsByUniv.get(r.id) ?? [],
    };
  });
}
