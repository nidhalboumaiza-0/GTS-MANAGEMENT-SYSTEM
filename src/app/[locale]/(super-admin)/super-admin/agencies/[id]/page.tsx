import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { getSuperAdminAgencyAnalytics, SuperAdminAgencyDetailView } from "@/features/super-admin";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function SuperAdminAgencyDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const detail = await getSuperAdminAgencyAnalytics(activeLocale, id);
  if (!detail) notFound();
  return <SuperAdminAgencyDetailView detail={detail} />;
}
