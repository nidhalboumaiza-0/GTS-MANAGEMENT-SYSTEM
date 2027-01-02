import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { forbidden, notFound } from "next/navigation";
import { StudentFormView } from "@/features/students";
import { getStudentDetail, getStudentFormOptions } from "@/features/students/queries";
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
  return { title: t("editStudentTitle"), description: t("description") };
}

function buildEditInitialValues(detail: NonNullable<Awaited<ReturnType<typeof getStudentDetail>>>) {
  return {
    firstName: detail.firstName,
    lastName: detail.lastName,
    nameAr: detail.nameAr ?? "",
    phone: detail.phone ?? "",
    email: detail.email ?? "",
    applicationEmail: detail.applicationEmail ?? "",
    address: detail.address ?? "",
    passportNumber: detail.passportNumber ?? "",
    passportExpiry: detail.passportExpiry ?? "",
    countryId: detail.countryId,
    studyPath: detail.studyPath,
    levelId: detail.levelId,
    desiredStudyFieldId: detail.desiredStudyFieldId ?? "",
    registeredOn: detail.registeredOn,
    assignedTo: detail.assignedToId,
    note: detail.note ?? "",
  };
}

export default async function EditStudentPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const [detail, options] = await Promise.all([
    getStudentDetail(activeLocale, id),
    getStudentFormOptions(activeLocale),
  ]);

  if (!detail) notFound();
  if (!detail.canEdit) forbidden();

  return (
    <StudentFormView
      options={options}
      studentId={detail.id}
      canEditRegisteredOn={detail.canEditRegisteredOn}
      initialPhotoUrl={detail.photoUrl}
      hasIdPhotoImage={detail.hasIdPhotoImage}
      initialValues={buildEditInitialValues(detail)}
    />
  );
}
