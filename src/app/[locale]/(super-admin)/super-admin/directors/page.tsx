import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { getSuperAdminPeople, SuperAdminPeopleView } from "@/features/super-admin";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function SuperAdminDirectorsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const { rows } = await getSuperAdminPeople(activeLocale, "admin");
  return <SuperAdminPeopleView titleKey="directors" subtitleKey="directors" rows={rows} showCreateDirector />;
}
