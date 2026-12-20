import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { InboxSyncView } from "@/features/emails";
import { LastRunStatusLine } from "@/features/emails/components/sync-status-banner";
import { getAdminInboxSyncData } from "@/features/emails/queries";
import { getSyncHealthStatus } from "@/features/emails/sync-status";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return { title: t("inboxSyncTitle"), description: t("description") };
}

export default async function ConfigInboxPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireAdmin({ locale: activeLocale });

  const [data, syncStatus] = await Promise.all([
    getAdminInboxSyncData(activeLocale),
    getSyncHealthStatus(),
  ]);
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><LastRunStatusLine status={syncStatus} /></div>
      <InboxSyncView status={data.status} runs={data.runs} />
    </div>
  );
}
