import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ActivityHistoryPanel } from "@/features/activity";
import { getActivityHistory } from "@/features/activity/queries";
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
  const t = await getTranslations({ locale: activeLocale, namespace: "metadata" });
  return { title: t("activityTitle"), description: t("description") };
}

export default async function ActivityLogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    actorId?: string;
    action?: string;
    studentId?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireAdmin({ locale: activeLocale });

  const currentFilters = {
    actorId: typeof sp.actorId === "string" ? sp.actorId : "",
    action: typeof sp.action === "string" ? sp.action : "all",
    studentId: typeof sp.studentId === "string" ? sp.studentId : "",
    fromDate: typeof sp.from === "string" ? sp.from : "",
    toDate: typeof sp.to === "string" ? sp.to : "",
  };

  const page = parsePageParam(sp.page);
  const data = await getActivityHistory(activeLocale, { ...currentFilters, page });
  const t = await getTranslations({ locale: activeLocale, namespace: "activity" });

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <ActivityHistoryPanel
        data={data}
        currentFilters={currentFilters}
        showEmployeeFilter
      />
    </div>
  );
}
