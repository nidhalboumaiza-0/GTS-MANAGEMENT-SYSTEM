import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { getSuperAdminPeople, SuperAdminPeopleView } from "@/features/super-admin";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function SuperAdminEmployeesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const { rows } = await getSuperAdminPeople(activeLocale, "employee");
  return <SuperAdminPeopleView titleKey="employees" subtitleKey="employees" rows={rows} />;
}
