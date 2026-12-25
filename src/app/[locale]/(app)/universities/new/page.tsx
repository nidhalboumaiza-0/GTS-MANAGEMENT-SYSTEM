import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { UniversityFormView } from "@/features/universities";
import { getUniversityFormOptions } from "@/features/universities/queries";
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
  return { title: t("newUniversityTitle"), description: t("description") };
}

export default async function NewUniversityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ country?: string; domain?: string; fromEmail?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const options = await getUniversityFormOptions(activeLocale);
  return (
    <UniversityFormView
      {...options}
      defaultCountryCode={sp.country?.toLowerCase()}
      defaultDomain={sp.domain}
    />
  );
}
