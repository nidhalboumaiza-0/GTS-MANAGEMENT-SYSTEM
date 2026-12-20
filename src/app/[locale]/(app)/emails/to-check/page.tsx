import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmailsToCheckView } from "@/features/emails";
import { LastRunStatusLine, SyncStatusBanner } from "@/features/emails/components/sync-status-banner";
import { getEmailsToCheckData } from "@/features/emails/queries-to-check";
import { getSyncHealthStatus } from "@/features/emails/sync-status";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { parsePageParam } from "@/lib/pagination";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return { title: t("emailsToCheckTitle"), description: t("description") };
}

export default async function EmailsToCheckPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireUser({ locale: activeLocale });

  const page = parsePageParam(sp.page);
  const [bundle, syncStatus] = await Promise.all([
    getEmailsToCheckData(activeLocale, page),
    getSyncHealthStatus(),
  ]);

  return (
    <div className="space-y-4">
      {session.profile.role !== "admin" ? <SyncStatusBanner status={syncStatus} isAdmin={false} /> : null}
      <div className="flex justify-end"><LastRunStatusLine status={syncStatus} /></div>
      <EmailsToCheckView bundle={bundle} />
    </div>
  );
}
