import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import {
  CountryExplorerWithScholarships,
  type DoctorateFilter,
  type UniversityListFilters,
  type UniversitySortKey,
} from "@/features/universities";
import { getCountryUniversities } from "@/features/universities/queries-explorer";
import { getPendingSuggestionsCountByEntity } from "@/features/universities/suggestions-queries";
import { getExplorerScholarships } from "@/features/visa-scholarships/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return { title: t("universitiesTitle"), description: t("description") };
}

const DOCTORATE_VALUES = new Set<DoctorateFilter>(["yes", "no"]);
const SORT_VALUES = new Set<UniversitySortKey>(["name_desc", "city_asc"]);

function cleanOpt(val: string | undefined): string | undefined {
  const trimmed = val?.trim();
  return trimmed ? trimmed : undefined;
}

function parseFilters(
  countryCode: string,
  sp: Record<string, string | undefined>,
): UniversityListFilters {
  const doc = sp.doctorate as DoctorateFilter;
  const sortKey = sp.sort as UniversitySortKey;
  const pageNum = Number.parseInt(sp.page ?? "1", 10);

  return {
    countryCode: countryCode.toLowerCase(),
    levelCode: cleanOpt(sp.level),
    fieldCode: cleanOpt(sp.field),
    cityOrRegion: cleanOpt(sp.city),
    doctorate: DOCTORATE_VALUES.has(doc) ? doc : "all",
    teachingLang: cleanOpt(sp.lang),
    usedOnly: sp.used === "1",
    q: cleanOpt(sp.q),
    sort: SORT_VALUES.has(sortKey) ? sortKey : "name_asc",
    view: sp.view === "table" ? "table" : "cards",
    showInactive: sp.inactive === "1",
    page: pageNum > 0 ? pageNum : 1,
  };
}

export default async function CountryUniversitiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; code: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale, code } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireUser({ locale: activeLocale });

  const filters = parseFilters(code, sp);
  const data = await getCountryUniversities(activeLocale, filters);
  if (!data) notFound();

  const scholarships = await getExplorerScholarships(activeLocale, {
    countryId: data.country.id,
  });
  const scholarshipPendingCounts = await getPendingSuggestionsCountByEntity(
    session.supabase,
    "scholarship",
    scholarships.map((s) => s.id),
  );
  const initialTab = sp.tab === "scholarships" ? "scholarships" : "universities";

  return (
    <CountryExplorerWithScholarships
      data={data}
      filters={filters}
      scholarships={scholarships}
      scholarshipPendingCounts={scholarshipPendingCounts}
      initialTab={initialTab}
    />
  );
}
