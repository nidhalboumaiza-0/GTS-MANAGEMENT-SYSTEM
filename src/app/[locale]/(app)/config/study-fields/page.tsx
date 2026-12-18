import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { AdminStudyFieldsView } from "@/features/universities";
import { getStudyFieldsAdmin } from "@/features/universities/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

export default async function ConfigStudyFieldsPage({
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

  const fields = await getStudyFieldsAdmin(activeLocale);
  return <AdminStudyFieldsView fields={fields} />;
}
