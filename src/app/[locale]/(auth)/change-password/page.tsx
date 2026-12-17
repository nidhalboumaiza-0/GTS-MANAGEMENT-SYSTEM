import type { Metadata } from "next";
import { Info } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { IllustrationSlot } from "@/components/ui/illustration-slot";
import { ChangePasswordForm, LogoutButton } from "@/features/auth";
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

  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center gap-6 bg-background p-4 sm:p-6">
      <div className="flex w-full max-w-md justify-end">
        <LanguageSwitcher />
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <IllustrationSlot name="change-password" />
          <CardTitle className="text-xl">{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {session.profile.must_change_password ? (
            <div className="flex items-start gap-2 rounded-control border border-warning-border bg-warning-bg p-3 text-start text-sm font-medium text-warning-fg">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{t("firstLoginNotice")}</span>
            </div>
          ) : null}
          <ChangePasswordForm />
        </CardContent>
        <CardFooter className="justify-between">
          <span className="truncate text-xs text-muted-foreground">
            {session.profile.full_name}
          </span>
          <LogoutButton variant="ghost" size="sm" />
        </CardFooter>
      </Card>
    </main>
  );
}
