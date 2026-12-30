import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PortalAccountView } from "@/features/student-portal/components/portal-account-view";
import { PortalShell } from "@/features/student-portal/components/portal-shell";
import { getPortalSession } from "@/features/student-portal/portal-queries";
import { routing, type AppLocale } from "@/i18n/routing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "portal.nav" });
  return { title: `${t("account")} — ${t("brand")}`, robots: { index: false, follow: false } };
}

export default async function PortalAccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await getPortalSession(activeLocale, true);
  return (
    <PortalShell firstName={session.firstName} allowPayments={session.allowPayments}>
      <PortalAccountView mustChangePassword={session.mustChangePassword} />
    </PortalShell>
  );
}
