import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { getSuperAdminPlatformAnalytics, SuperAdminOverviewView } from "@/features/super-admin";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function SuperAdminOverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const data = await getSuperAdminPlatformAnalytics(activeLocale);
  return <SuperAdminOverviewView data={data} />;
}
