import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { StudentFormsWorkspace } from "@/features/pdf-forms";
import { getStudentFormsPageBundle } from "@/features/pdf-forms/queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "pdfForms.workspace" });
  return { title: t("metaTitle") };
}

export default async function StudentFormsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ templateId?: string }>;
}) {
  const [{ locale, id }, sp] = await Promise.all([params, searchParams]);
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const bundle = await getStudentFormsPageBundle(activeLocale, id);
  if (!bundle) notFound();

  return <StudentFormsWorkspace {...bundle} initialTemplateId={sp.templateId ?? null} />;
}
