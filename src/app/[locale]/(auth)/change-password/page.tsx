import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthShell, ChangePasswordForm, LogoutButton } from "@/features/auth";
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
  return {
    title: t("changePasswordTitle"),
    description: t("description"),
  };
}

export default async function ChangePasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);

  const session = await requireUser({
    locale: activeLocale,
    allowMustChangePassword: true,
  });

  const t = await getTranslations("auth.changePassword");
  const notice = session.profile.must_change_password ? (
    <div className="flex items-start gap-3 rounded-card border border-warning-border bg-warning-bg p-4 text-start text-sm text-warning-fg">
      <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <span className="font-medium">{t("firstLoginNotice")}</span>
    </div>
  ) : null;

  const footer = (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 text-start">
        <p className="text-xs text-muted-foreground">{t("signedInAs")}</p>
        <p className="truncate text-sm font-medium text-foreground">{session.profile.full_name}</p>
      </div>
      <LogoutButton variant="ghost" size="sm" />
    </div>
  );

  return (
    <AuthShell title={t("title")} subtitle={t("subtitle")} notice={notice} footer={footer}>
      <ChangePasswordForm />
    </AuthShell>
  );
}
