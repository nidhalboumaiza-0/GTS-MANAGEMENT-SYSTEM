import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { UniversityFormView } from "@/features/universities";
import { getUniversityFormOptions } from "@/features/universities/queries";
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
  return { title: t("newUniversityTitle"), description: t("description") };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NewUniversityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ country?: string; domain?: string; fromEmail?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const session = await requireUser({ locale: activeLocale });

  // C6: Load source email with the user's own session (never restricted, never auto-calls AI).
  let initialEmailText: string | undefined;
  let initialEmailSender: string | null = null;
  let initialEmailSenderName: string | null = null;
  if (sp.fromEmail && UUID_RE.test(sp.fromEmail)) {
    const { data: emailRow } = await session.supabase
      .from("emails")
      .select("subject, sender, sender_name, body_text, is_restricted")
      .eq("id", sp.fromEmail)
      .eq("is_restricted", false)
      .maybeSingle();
    if (emailRow && !emailRow.is_restricted) {
      initialEmailText = [emailRow.subject, emailRow.body_text].filter(Boolean).join("\n\n").slice(0, 30_000);
      initialEmailSender = emailRow.sender;
      initialEmailSenderName = emailRow.sender_name;
    }
  }

  const options = await getUniversityFormOptions(activeLocale);
  return (
    <UniversityFormView
      {...options}
      defaultCountryCode={sp.country?.toLowerCase()}
      defaultDomain={sp.domain}
      initialEmailText={initialEmailText}
      initialEmailSender={initialEmailSender}
      initialEmailSenderName={initialEmailSenderName}
    />
  );
}
