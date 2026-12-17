import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getActivityHistory } from "@/features/activity/queries";
import { getStudentChecklist } from "@/features/documents/queries";
import { StudentDetailView } from "@/features/students";
import { getStudentDetail } from "@/features/students/queries";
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
  return { title: t("studentDetailTitle"), description: t("description") };
}

export default async function StudentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const detail = await getStudentDetail(activeLocale, id);
  if (!detail) notFound();

  const sp = await searchParams;
  const initialTab = sp.tab === "history" && detail.isAdmin ? "history" : "overview";
  const activityFilters = {
    action: typeof sp.action === "string" ? sp.action : "all",
    studentId: detail.id,
    fromDate: typeof sp.from === "string" ? sp.from : "",
    toDate: typeof sp.to === "string" ? sp.to : "",
  };

  const [checklist, activityData] = await Promise.all([
    getStudentChecklist(activeLocale, detail.id),
    detail.isAdmin
      ? getActivityHistory(activeLocale, { ...activityFilters, limit: 50 })
      : Promise.resolve(null),
  ]);

  return (
    <StudentDetailView
      detail={detail}
      checklist={checklist}
      initialTab={initialTab}
      activityData={activityData}
      activityFilters={activityFilters}
    />
  );
}
