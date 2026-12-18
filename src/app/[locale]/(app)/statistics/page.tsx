import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { parseStatisticsSearchParams, StatisticsView } from "@/features/statistics";
import { getStatisticsPageBundle } from "@/features/statistics/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const t = await getTranslations({ locale: activeLocale, namespace: "metadata" });
  return { title: t("statisticsTitle"), description: t("description") };
}

export default async function StatisticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireUser({ locale: activeLocale });
  const isAdmin = session.profile.role === "admin";
  const filters = parseStatisticsSearchParams(await searchParams, isAdmin);
  const bundle = await getStatisticsPageBundle(activeLocale, filters);

  return <StatisticsView bundle={bundle} />;
}
