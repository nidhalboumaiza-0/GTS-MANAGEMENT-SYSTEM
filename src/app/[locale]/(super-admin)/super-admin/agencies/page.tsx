import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { getSuperAdminPlatformAnalytics, SuperAdminAgenciesView } from "@/features/super-admin";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function SuperAdminAgenciesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const data = await getSuperAdminPlatformAnalytics(activeLocale);
  return <SuperAdminAgenciesView agencies={data.agencies} />;
}
