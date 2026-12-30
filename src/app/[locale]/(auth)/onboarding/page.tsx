import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DirectorOnboardingView } from "@/features/branding";
import { redirect } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { getAgencyBrandingById } from "@/lib/branding/server";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "branding.onboarding" });
  return { title: t("title") };
}

export default async function DirectorOnboardingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireAdmin({ locale: activeLocale });
  const branding = await getAgencyBrandingById(session.profile.agency_id);
  if (branding.onboardingCompleted) {
    redirect({ href: "/dashboard", locale: activeLocale });
  }

  return (
    <DirectorOnboardingView
      initialAgencyName={branding.name}
      initialSaasName={branding.saasName}
      initialColor={branding.primaryColor}
      initialDirectorName={session.profile.full_name}
    />
  );
}
