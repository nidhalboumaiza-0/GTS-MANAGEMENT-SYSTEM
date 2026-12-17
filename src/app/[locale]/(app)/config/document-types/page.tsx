import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { CatalogConfigView } from "@/features/config";
import { getDocumentTypesConfig } from "@/features/config/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

export default async function ConfigDocumentTypesPage({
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

  const documentTypes = await getDocumentTypesConfig(activeLocale);
  return <CatalogConfigView kind="documentTypes" items={documentTypes} />;
}
