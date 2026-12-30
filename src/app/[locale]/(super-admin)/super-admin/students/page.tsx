import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { getSuperAdminStudents, SuperAdminStudentsView } from "@/features/super-admin";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function SuperAdminStudentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const { rows } = await getSuperAdminStudents(activeLocale);
  return <SuperAdminStudentsView rows={rows} />;
}
