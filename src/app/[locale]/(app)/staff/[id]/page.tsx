import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getActivityHistory } from "@/features/activity/queries";
import { StaffDetailView } from "@/features/staff";
import { getStaffDetail } from "@/features/staff/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { parsePageParam } from "@/lib/pagination";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  const t = await getTranslations({
    locale: activeLocale,
    namespace: "metadata",
  });
  return {
    title: t("staffDetailTitle"),
  };
}

export default async function StaffDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{
    tab?: string;
    action?: string;
    studentId?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const { locale, id } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);

  await requireAdmin({ locale: activeLocale });
  const result = await getStaffDetail(activeLocale, id);
  if (!result) {
    notFound();
  }

  const initialTab = sp.tab === "history" ? "history" : "overview";
  const activityFilters = {
    action: typeof sp.action === "string" ? sp.action : "all",
    studentId: typeof sp.studentId === "string" ? sp.studentId : "",
    fromDate: typeof sp.from === "string" ? sp.from : "",
    toDate: typeof sp.to === "string" ? sp.to : "",
  };

  const activityData = await getActivityHistory(activeLocale, {
    actorId: id,
    action: activityFilters.action,
    studentId: activityFilters.studentId,
    fromDate: activityFilters.fromDate,
    toDate: activityFilters.toDate,
    page: parsePageParam(sp.page),
  });

  return (
    <StaffDetailView
      detail={result.detail}
      currentUserId={result.currentUserId}
      initialTab={initialTab}
      activityData={activityData}
      activityFilters={activityFilters}
    />
  );
}
