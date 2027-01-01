import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { parseTrainingFilters, TrainingCountryView } from "@/features/training-centres";
import { getTrainingCentresList } from "@/features/training-centres/queries";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function TrainingCentresCountryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, code } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const filters = parseTrainingFilters(await searchParams, code);
  const result = await getTrainingCentresList(activeLocale, filters);
  if (!result.country) notFound();
  return <TrainingCountryView result={result} filters={filters} />;
}
