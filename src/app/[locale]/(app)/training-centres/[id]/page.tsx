import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { getStartApplicationStudents, getUniversityAgencyHistory } from "@/features/applications/queries";
import { TrainingDetailView } from "@/features/training-centres";
import { getTrainingCentreDetail } from "@/features/training-centres/queries";
import { loadUniversityTranslations } from "@/features/universities/ai/translate-university";
import { getUniversityContactsForDetail } from "@/features/universities/contacts-queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export default async function TrainingCentreDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireUser({ locale: activeLocale });

  const [detail, contacts, agencyHistory, startAppStudents] = await Promise.all([
    getTrainingCentreDetail(activeLocale, id),
    getUniversityContactsForDetail(activeLocale, id),
    getUniversityAgencyHistory(activeLocale, id),
    getStartApplicationStudents(activeLocale),
  ]);
  if (!detail) notFound();

  const translations = await loadUniversityTranslations(session.supabase, {
    id: detail.id,
    how_to_apply: detail.visaNotes,
    language_requirement: detail.languageLevel,
    required_documents: detail.minimumDiploma ? { licence: [detail.minimumDiploma], master: [], doctorate: [] } : {},
  });

  return (
    <TrainingDetailView
      detail={detail}
      contacts={contacts}
      translations={translations}
      agencyHistory={agencyHistory}
      startAppStudents={startAppStudents}
    />
  );
}
