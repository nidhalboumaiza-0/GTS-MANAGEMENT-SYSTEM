import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { ReplyTemplatesView } from "@/features/assistant";
import { getReplyTemplatesAdminData } from "@/features/assistant/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

export default async function ReplyTemplatesConfigPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireAdmin({ locale: activeLocale });

  const templates = await getReplyTemplatesAdminData(activeLocale);
  return <ReplyTemplatesView templates={templates} />;
}
