import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getPendingSuggestionsCountByEntity } from "@/features/universities/suggestions-queries";
import { ExplorerVisaView } from "@/features/visa-scholarships";
import { getCountryVisaGuides } from "@/features/visa-scholarships/queries";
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

export default async function CountryVisaPage({
  params,
}: {
  params: Promise<{ locale: string; code: string }>;
}) {
  const { locale, code } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireUser({ locale: activeLocale });

  const data = await getCountryVisaGuides(activeLocale, code);
  if (!data) notFound();

  const pendingSuggestionCounts = await getPendingSuggestionsCountByEntity(
    session.supabase,
    "visa_rule",
    data.guides.map((g) => g.id),
  );

  return (
    <ExplorerVisaView
      country={data.country}
      guides={data.guides}
      pendingSuggestionCounts={pendingSuggestionCounts}
    />
  );
}
