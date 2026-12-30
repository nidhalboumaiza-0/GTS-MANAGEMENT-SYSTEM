import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { AuthShell } from "@/features/auth";
import { PortalLoginForm } from "@/features/student-portal/components/portal-login-form";
import { PortalLanguageSwitch } from "@/features/student-portal/components/portal-shell";
import { routing, type AppLocale } from "@/i18n/routing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "portal.login" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function PortalLoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const t = await getTranslations({ locale: activeLocale, namespace: "portal.login" });

  return (
    <AuthShell
      title={t("title")}
      subtitle={t("subtitle")}
      restrictedLabel={t("restrictedLabel")}
      headerRight={
        <>
          <ThemeSwitcher />
          <PortalLanguageSwitch />
        </>
      }
    >
      <PortalLoginForm />
    </AuthShell>
  );
}
