import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { CountriesConfigView } from "@/features/config";
import { getCountriesConfig } from "@/features/config/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

export default async function ConfigCountriesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireAdmin({ locale: activeLocale });

  const countries = await getCountriesConfig(activeLocale);
  return <CountriesConfigView countries={countries} />;
}
