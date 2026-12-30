import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PortalProfileView } from "@/features/student-portal/components/portal-profile-view";
import { PortalShell } from "@/features/student-portal/components/portal-shell";
import { getPortalProfile } from "@/features/student-portal/portal-queries";
import { routing, type AppLocale } from "@/i18n/routing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "portal.nav" });
  return { title: `${t("profile")} — ${t("brand")}`, robots: { index: false, follow: false } };
}

export default async function PortalProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const { session, profile } = await getPortalProfile(activeLocale);
  return (
    <PortalShell firstName={session.firstName} allowPayments={session.allowPayments}>
      {profile ? <PortalProfileView profile={profile} /> : null}
    </PortalShell>
  );
}
