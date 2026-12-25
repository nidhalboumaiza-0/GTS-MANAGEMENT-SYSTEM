import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { DailyDigestView } from "@/features/emails/components/daily-digest-view";
import { getDailyDigestData } from "@/features/emails/digest-queries";
import { getSyncHealthStatus } from "@/features/emails/sync-status";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function DailyDigestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);

  const pick = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const filters = {
    from: pick("from"),
    to: pick("to"),
    studentId: pick("studentId"),
    category: pick("category"),
    urgentOnly: pick("urgent") === "1",
  };

  const [digest, syncStatus] = await Promise.all([
    getDailyDigestData(activeLocale, filters),
    getSyncHealthStatus(),
  ]);

  return (
    <DailyDigestView
      groups={digest.groups}
      students={digest.students}
      domainSuggestions={digest.domainSuggestions}
      totalItems={digest.totalItems}
      filters={filters}
      appliedFrom={digest.appliedFrom}
      appliedTo={digest.appliedTo}
      isAdmin={digest.isAdmin}
      syncStatus={syncStatus}
    />
  );
}
