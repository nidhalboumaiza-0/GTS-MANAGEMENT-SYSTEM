import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { TrainingHomeView } from "@/features/training-centres";
import { getTrainingCentresHome, getTrainingCentresList } from "@/features/training-centres/queries";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function TrainingCentresHomePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const sp = await searchParams;
  const rawQ = Array.isArray(sp.q) ? sp.q[0] : sp.q;
  const query = rawQ?.trim() ?? "";

  const [home, search] = await Promise.all([
    getTrainingCentresHome(activeLocale),
    query ? getTrainingCentresList(activeLocale, { q: query, page: 1 }) : Promise.resolve({ items: [], totalCount: 0 }),
  ]);

  return (
    <TrainingHomeView
      countries={home.countries}
      initialQuery={query}
      searchResults={search.items}
      searchTotal={search.totalCount}
    />
  );
}
