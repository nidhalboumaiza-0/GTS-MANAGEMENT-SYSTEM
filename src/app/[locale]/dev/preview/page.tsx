import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { PreviewShowcase } from "@/components/layout/preview-showcase";
import { routing } from "@/i18n/routing";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  if (process.env.NODE_ENV === "production") {
    return {};
  }

  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: "metadata" });
  return {
    title: t("previewTitle"),
    description: t("previewDescription"),
  };
}

export default async function DevPreviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  await connection();

  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <AppShell>
      <PreviewShowcase />
    </AppShell>
  );
}
