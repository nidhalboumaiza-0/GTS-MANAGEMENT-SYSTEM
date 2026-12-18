import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FavouritesView } from "@/features/universities";
import { getFavouriteUniversities } from "@/features/universities/queries";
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
  return { title: t("favouritesTitle"), description: t("description") };
}

export default async function FavouritesUniversitiesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const items = await getFavouriteUniversities(activeLocale);
  return <FavouritesView items={items} />;
}
