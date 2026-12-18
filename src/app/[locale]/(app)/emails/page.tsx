import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AdminEmailsView } from "@/features/emails";
import { getAdminEmailsQueueData } from "@/features/emails/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { parsePageParam } from "@/lib/pagination";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return { title: t("emailsTitle"), description: t("description") };
}

export default async function AdminEmailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireAdmin({ locale: activeLocale });

  const initialTab = sp.tab === "restricted" ? "restricted" : "unmatched";
  const page = parsePageParam(sp.page);
  const bundle = await getAdminEmailsQueueData(
    activeLocale,
    initialTab === "unmatched" ? page : 1,
    initialTab === "restricted" ? page : 1,
  );

  return <AdminEmailsView bundle={bundle} initialTab={initialTab} />;
}
