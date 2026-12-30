import * as React from "react";
import { GraduationCap, Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AuthBrandPanel, type AuthBrandCopy } from "./auth-brand-panel";

/**
 * Split layout shared by the login and change-password screens: brand panel on large
 * screens, focused form column everywhere. No language switcher here: the language is
 * changed inside the app, after sign-in.
 */
function MobileBrandBar({ appName, headerRight }: { appName: string; headerRight?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 lg:hidden">
        <span className="flex size-9 items-center justify-center rounded-control bg-primary text-primary-foreground"><GraduationCap className="size-5" aria-hidden="true" /></span>
        <span className="text-base font-semibold tracking-tight text-foreground">{appName}</span>
      </div>
      {headerRight ? <div className="ms-auto flex items-center gap-2">{headerRight}</div> : null}
    </div>
  );
}

export async function AuthShell({
  title,
  subtitle,
  notice,
  headerRight,
  footer,
  restrictedLabel,
  brandCopy,
  children,
}: {
  title: string;
  subtitle: string;
  notice?: React.ReactNode;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  restrictedLabel?: string;
  brandCopy?: AuthBrandCopy;
  children: React.ReactNode;
}) {
  const t = await getTranslations("auth.shell");
  const tShell = await getTranslations("shell");
  const year = new Date().getFullYear();

  return (
    <main className="grid min-h-dvh flex-1 bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <AuthBrandPanel copy={brandCopy} />
      <section className="flex min-w-0 flex-col px-5 py-6 sm:px-10 sm:py-8">
        <MobileBrandBar appName={tShell("appName")} headerRight={headerRight} />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10 sm:py-14">
          <header className="mb-8 space-y-2 text-start">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{subtitle}</p>
          </header>
          {notice ? <div className="mb-6">{notice}</div> : null}
          {children}
          {footer ? <div className="mt-8 border-t border-border pt-5">{footer}</div> : null}
        </div>
        <footer className="flex flex-col items-center gap-1 text-center text-xs text-muted-foreground sm:flex-row sm:justify-between">
          <span className="inline-flex items-center gap-1.5"><Lock className="size-3.5" aria-hidden="true" />{restrictedLabel ?? t("restricted")}</span>
          <span dir="ltr">{t("copyright", { year })}</span>
        </footer>
      </section>
    </main>
  );
}
