import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PortalHomeView } from "@/features/student-portal/components/portal-home-view";
import { PortalShell } from "@/features/student-portal/components/portal-shell";
import { getPortalHome } from "@/features/student-portal/portal-queries";
import { routing, type AppLocale } from "@/i18n/routing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "portal.nav" });
  return { title: `${t("home")} — ${t("brand")}`, robots: { index: false, follow: false } };
}

export default async function PortalHomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const { session, home } = await getPortalHome(activeLocale);
  return (
    <PortalShell firstName={session.firstName} allowPayments={session.allowPayments}>
      {home ? <PortalHomeView home={home} allowPayments={session.allowPayments} /> : null}
    </PortalShell>
  );
}
