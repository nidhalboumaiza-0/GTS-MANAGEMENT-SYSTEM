import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getActivityHistory } from "@/features/activity/queries";
import { getStudentNotesData } from "@/features/assistant/queries";
import { getStudentApplicationsData } from "@/features/applications/queries";
import { getStudentCredentialSummary } from "@/features/credentials/queries";
import { getStudentEmailsData } from "@/features/emails/queries-student";
import { parseStudentMailParams } from "@/features/emails/mail-params";
import { getStudentTasksAndAiChanges } from "@/features/emails/queries-to-check";
import { getStudentChecklistsBundle } from "@/features/documents/queries";
import { getStudentIdentityData } from "@/features/pdf-forms/queries";
import { getStudentPortalAccountSummary } from "@/features/student-portal/staff-account-queries";
import { StudentDetailView } from "@/features/students";
import { getStudentDetail } from "@/features/students/queries";
import { getStudentFilesBundle } from "@/features/visa-scholarships/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { parsePageParam } from "@/lib/pagination";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return { title: t("studentDetailTitle"), description: t("description") };
}

function parsePageParams(sp: Record<string, string | string[] | undefined>) {
  const initialNewAppUniversityId = typeof sp.newAppFor === "string" ? sp.newAppFor : null;
  const activityFilters = {
    actorId: typeof sp.actorId === "string" ? sp.actorId : "",
    action: typeof sp.action === "string" ? sp.action : "all",
    fromDate: typeof sp.from === "string" ? sp.from : "",
    toDate: typeof sp.to === "string" ? sp.to : "",
    page: parsePageParam(sp.page),
  };
  return { initialNewAppUniversityId, activityFilters };
}

export default async function StudentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const detail = await getStudentDetail(activeLocale, id);
  if (!detail) notFound();

  const query = await searchParams;
  const parsed = parsePageParams(query);
  const activityFilters = { ...parsed.activityFilters, studentId: detail.id };
  const mailParams = query.tab === "emails" ? parseStudentMailParams(query) : {};
  const [checklistsBundle, studentFilesBundle, applicationsBundle, credentialSummary, emailsBundle, tasksBundle, notesRecord, identityData, portalAccountSummary, activityData] = await Promise.all([
    getStudentChecklistsBundle(activeLocale, detail.id), getStudentFilesBundle(activeLocale, detail.id),
    getStudentApplicationsData(activeLocale, detail.id, { countryId: detail.countryId, levelId: detail.levelId, studyPath: detail.studyPath, desiredStudyFieldId: detail.desiredStudyFieldId }, parsed.initialNewAppUniversityId ?? undefined),
    getStudentCredentialSummary(activeLocale, detail.id), getStudentEmailsData(activeLocale, detail.id, mailParams),
    getStudentTasksAndAiChanges(activeLocale, detail.id), getStudentNotesData(activeLocale, detail.id),
    getStudentIdentityData(activeLocale, detail.id), getStudentPortalAccountSummary(activeLocale, detail.id),
    detail.isAdmin ? getActivityHistory(activeLocale, activityFilters) : Promise.resolve(null),
  ]);

  return (
    <StudentDetailView
      detail={detail} applicationFileId={checklistsBundle.applicationFileId} checklist={checklistsBundle.applicationItems}
      itemsByFileId={checklistsBundle.itemsByFileId} onePerYearTypes={checklistsBundle.onePerYearTypes}
      allDocumentTypes={checklistsBundle.allDocumentTypes} studentFilesBundle={studentFilesBundle}
      applicationsBundle={applicationsBundle} credentialSummary={credentialSummary} emailsBundle={emailsBundle}
      tasksBundle={tasksBundle} notesRecord={notesRecord} identityData={identityData}
      portalAccountSummary={portalAccountSummary} initialNewAppUniversityId={parsed.initialNewAppUniversityId}
      activityData={activityData} activityFilters={activityFilters}
    />
  );
}
