import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { SuperAdminShell } from "@/features/super-admin";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireSuperAdmin } from "@/lib/auth/super-admin";

export default async function SuperAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireSuperAdmin({ locale: activeLocale });
  return <SuperAdminShell email={session.email}>{children}</SuperAdminShell>;
}
