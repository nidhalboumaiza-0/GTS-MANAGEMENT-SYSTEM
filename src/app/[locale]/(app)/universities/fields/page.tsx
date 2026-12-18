import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SpecialtyIndexView } from "@/features/universities";
import { getStudyFieldsIndex } from "@/features/universities/queries-explorer";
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
  return { title: t("studyFieldsTitle"), description: t("description") };
}

export default async function UniversitiesFieldsPage({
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

  const fields = await getStudyFieldsIndex(activeLocale);
  return <SpecialtyIndexView fields={fields} />;
}
