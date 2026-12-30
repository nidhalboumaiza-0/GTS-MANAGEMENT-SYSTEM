import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import {
  getStartApplicationStudents,
  getUniversityAgencyHistory,
} from "@/features/applications/queries";
import { UniversityDetailView } from "@/features/universities";
import { loadUniversityTranslations } from "@/features/universities/ai/translate-university";
import { getUniversityContactsForDetail } from "@/features/universities/contacts-queries";
import { getUniversityLevelDocsBundle } from "@/features/universities/level-docs-queries";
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

async function loadDetailBundle(locale: AppLocale, id: string, role: string, supabase: Parameters<typeof getUniversityPendingSuggestionsCount>[0]) {
  const [detail, options, pickerOptions, agencyHistory, startStudents, scholarships, contacts, levelDocsBundle] = await Promise.all([
    getUniversityDetail(locale, id),
    getUniversityFormOptions(locale),
    role === "admin" ? getUniversityPickerOptions(locale) : Promise.resolve([]),
    getUniversityAgencyHistory(locale, id),
    getStartApplicationStudents(locale),
    getExplorerScholarships(locale, { universityId: id }),
    getUniversityContactsForDetail(locale, id),
    getUniversityLevelDocsBundle(locale, id),
  ]);
  if (!detail) return null;
  const [pendingSuggestionsCount, scholarshipPendingCounts, translations] = await Promise.all([
    getUniversityPendingSuggestionsCount(supabase, detail.id, detail.programs.map((p) => p.id)),
    getPendingSuggestionsCountByEntity(supabase, "scholarship", scholarships.map((s) => s.id)),
    loadUniversityTranslations(supabase, { id: detail.id, how_to_apply: detail.howToApply, language_requirement: detail.languageRequirement, required_documents: detail.requiredDocuments }),
  ]);
  return { detail, allLevels: options.levels, allFields: options.fields, pickerOptions, agencyHistory, startStudents, scholarships, contacts, levelDocsBundle, pendingSuggestionsCount, scholarshipPendingCounts, translations };
}

export default async function UniversityDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireUser({ locale: activeLocale });
  const bundle = await loadDetailBundle(activeLocale, id, session.profile.role, session.supabase);
  if (!bundle) notFound();
  return <UniversityDetailView {...bundle} />;
}
