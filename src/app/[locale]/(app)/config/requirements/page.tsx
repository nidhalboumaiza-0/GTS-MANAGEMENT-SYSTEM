import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { RequirementsMatrixView } from "@/features/config";
import { getRequirementsMatrixData } from "@/features/config/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

export default async function ConfigRequirementsPage({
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

  const data = await getRequirementsMatrixData(activeLocale);
  return <RequirementsMatrixView data={data} />;
}
