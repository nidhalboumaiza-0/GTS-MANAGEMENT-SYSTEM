import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { UniversityFormView } from "@/features/universities";
import { getUniversityDetail, getUniversityFormOptions } from "@/features/universities/queries";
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
  return { title: t("editUniversityTitle"), description: t("description") };
}

export default async function EditUniversityPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const [detail, options] = await Promise.all([
    getUniversityDetail(activeLocale, id),
    getUniversityFormOptions(activeLocale),
  ]);
  if (!detail) notFound();

  return <UniversityFormView initial={detail} {...options} />;
}
