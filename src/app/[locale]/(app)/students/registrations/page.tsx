import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { RegistrationsMonthView } from "@/features/students";
import { getTodayInTunis } from "@/features/students/passport-expiry";
import { getStudentsList } from "@/features/students/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return { title: t("registrationsTitle"), description: t("description") };
}

function parseIntRange(raw: string | string[] | undefined, min: number, max: number, fallback: number): number {
  if (typeof raw !== "string") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

export default async function RegistrationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const [todayY, todayM] = getTodayInTunis().split("-").map(Number);
  const sp = await searchParams;
  const year = parseIntRange(sp.year, 2000, 2100, todayY ?? 2026);
  const month = parseIntRange(sp.month, 1, 12, todayM ?? 1);
  const page = parseIntRange(sp.page, 1, 10000, 1);

  const data = await getStudentsList(activeLocale, {
    tab: "all",
    year,
    month,
    owedOnly: false,
    page,
  }, 100, false);

  return <RegistrationsMonthView data={data} year={year} month={month} />;
}
