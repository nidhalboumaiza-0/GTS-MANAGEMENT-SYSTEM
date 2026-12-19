import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import {
  getStartApplicationStudents,
  getUniversityAgencyHistory,
} from "@/features/applications/queries";
import { UniversityDetailView } from "@/features/universities";
import { getUniversityContactsForDetail } from "@/features/universities/contacts-queries";
import {
  getUniversityDetail,
  getUniversityFormOptions,
  getUniversityPickerOptions,
} from "@/features/universities/queries";
import {
  getPendingSuggestionsCountByEntity,
  getUniversityPendingSuggestionsCount,
} from "@/features/universities/suggestions-queries";
import { getExplorerScholarships } from "@/features/visa-scholarships/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  const detail = await getUniversityDetail(locale, id).catch(() => null);
  return {
    title: detail ? `${detail.name} — ${t("universitiesTitle")}` : t("universitiesTitle"),
    description: t("description"),
  };
}

export default async function UniversityDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireUser({ locale: activeLocale });

  const [detail, options, pickerOptions, agencyHistory, startStudents, scholarships, contacts] = await Promise.all([
    getUniversityDetail(activeLocale, id),
    getUniversityFormOptions(activeLocale),
    session.profile.role === "admin"
      ? getUniversityPickerOptions(activeLocale)
      : Promise.resolve([]),
    getUniversityAgencyHistory(activeLocale, id),
    getStartApplicationStudents(activeLocale),
    getExplorerScholarships(activeLocale, { universityId: id }),
    getUniversityContactsForDetail(activeLocale, id),
  ]);

  if (!detail) notFound();

  const [pendingSuggestionsCount, scholarshipPendingCounts] = await Promise.all([
    getUniversityPendingSuggestionsCount(
      session.supabase,
      detail.id,
      detail.programs.map((p) => p.id),
    ),
    getPendingSuggestionsCountByEntity(
      session.supabase,
      "scholarship",
      scholarships.map((s) => s.id),
    ),
  ]);

  return (
    <UniversityDetailView
      detail={detail}
      allLevels={options.levels}
      allFields={options.fields}
      pickerOptions={pickerOptions}
      agencyHistory={agencyHistory}
      startStudents={startStudents}
      scholarships={scholarships}
      contacts={contacts}
      pendingSuggestionsCount={pendingSuggestionsCount}
      scholarshipPendingCounts={scholarshipPendingCounts}
    />
  );
}
