import type { Metadata } from "next";
import { GraduationCap } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { IllustrationSlot } from "@/components/ui/illustration-slot";
import { LoginForm } from "@/features/auth";
import { redirect } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { getStaffSession } from "@/lib/auth";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return {
    title: t("loginTitle"),
    description: t("description"),
  };
}

export default async function LoginPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);

  const session = await getStaffSession();
  if (session) {
    if (session.profile.must_change_password) {
      redirect({ href: "/change-password", locale: activeLocale });
    }
    redirect({ href: "/", locale: activeLocale });
  }

  const t = await getTranslations("auth.login");
  const tShell = await getTranslations("shell");

  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center gap-6 bg-background p-4 sm:p-6">
      <div className="flex w-full max-w-md items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
            <GraduationCap className="size-5" aria-hidden="true" />
          </div>
          <span className="text-base font-semibold text-foreground">
            {tShell("appName")}
          </span>
        </div>
        <LanguageSwitcher />
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <IllustrationSlot name="login" />
          <CardTitle className="text-xl">{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
