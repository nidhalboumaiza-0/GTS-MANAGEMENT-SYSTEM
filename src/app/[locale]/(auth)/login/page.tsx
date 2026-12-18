import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthShell, LoginForm } from "@/features/auth";
import { redirect } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { getStaffSession } from "@/lib/auth";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return {
    title: t("loginTitle"),
    description: t("description"),
  };
}

export default async function LoginPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);

  const session = await getStaffSession();
  if (session) {
    if (session.profile.must_change_password) {
      redirect({ href: "/change-password", locale: activeLocale });
    }
    redirect({ href: "/", locale: activeLocale });
  }

  const t = await getTranslations("auth.login");

  return (
    <AuthShell title={t("title")} subtitle={t("subtitle")}>
      <LoginForm />
    </AuthShell>
  );
}
