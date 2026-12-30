import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { RequirementsHubView } from "@/features/config";
import { getRequirementsHubData } from "@/features/config/requirements-hub-queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

export default async function ConfigRequirementsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireAdmin({ locale: activeLocale });

  const sp = await searchParams;
  const initialTab = typeof sp.tab === "string" ? sp.tab : undefined;
  const data = await getRequirementsHubData(activeLocale);
  return <RequirementsHubView data={data} initialTab={initialTab} />;
}
