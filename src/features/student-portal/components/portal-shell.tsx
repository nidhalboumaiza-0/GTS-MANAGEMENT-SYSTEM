"use client";

import * as React from "react";
import { Briefcase, CreditCard, FileText, Home, Settings, Stamp, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BrandLogoMark } from "@/components/layout/brand-logo";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/portal", key: "home", icon: Home },
  { href: "/portal/documents", key: "documents", icon: FileText },
  { href: "/portal/applications", key: "applications", icon: Briefcase },
  { href: "/portal/visa", key: "visa", icon: Stamp },
  { href: "/portal/profile", key: "profile", icon: User },
  { href: "/portal/account", key: "account", icon: Settings },
] as const;

const PAYMENTS_NAV = { href: "/portal/payments", key: "payments", icon: CreditCard } as const;

const LOCALE_LABELS: Record<AppLocale, string> = { fr: "FR", en: "EN", ar: "ع" };

export function PortalLanguageSwitch() {
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("portal.nav");

  return (
    <div role="group" aria-label={t("languageLabel")} className="inline-flex items-center rounded-full border border-border bg-surface-subtle p-0.5">
      {routing.locales.map((loc) => (
        <button
          key={loc}
          type="button"
          onClick={() => router.replace(pathname, { locale: loc })}
          aria-pressed={locale === loc}
          className={cn(
            "min-h-8 min-w-8 rounded-full px-2.5 text-xs font-semibold transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            locale === loc ? "bg-surface text-primary shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {LOCALE_LABELS[loc]}
        </button>
      ))}
    </div>
  );
}

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/portal") return pathname === "/portal";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function PortalDesktopSidebar({
  pathname,
  allowPayments,
  brandName,
  brandLogoUrl,
}: {
  pathname: string;
  allowPayments: boolean;
  brandName: string;
  brandLogoUrl?: string | null;
}) {
  const t = useTranslations("portal.nav");
  const items = allowPayments ? [...NAV_ITEMS.slice(0, 4), PAYMENTS_NAV, ...NAV_ITEMS.slice(4)] : [...NAV_ITEMS];
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-e border-border bg-surface md:flex">
      <div className="flex h-16 items-center gap-2.5 border-b border-border px-5">
        <BrandLogoMark logoUrl={brandLogoUrl} alt={brandName} size="md" />
        <span className="truncate text-base font-semibold tracking-tight text-foreground">{brandName}</span>
      </div>
      <nav aria-label={t("ariaLabel")} className="flex-1 space-y-1 p-3">
        {items.map(({ href, key, icon: Icon }) => {
          const active = isNavActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex min-h-touch items-center gap-3 rounded-control px-3 py-2 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{t(key)}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

function PortalMobileBottomBar({ pathname }: { pathname: string }) {
  const t = useTranslations("portal.nav");
  return (
    <nav aria-label={t("ariaLabel")} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur md:hidden">
      <div className="grid grid-cols-6 gap-0.5 px-1 py-1">
        {NAV_ITEMS.map(({ href, key, icon: Icon }) => {
          const active = isNavActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-touch flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1 text-center text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate text-xs leading-tight">{t(`short.${key}`)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function PortalShell({
  firstName,
  allowPayments = false,
  brandName,
  brandLogoUrl,
  children,
}: {
  firstName: string;
  allowPayments?: boolean;
  brandName?: string;
  brandLogoUrl?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const t = useTranslations("portal.nav");
  const resolvedBrand = brandName?.trim() || t("brand");
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <PortalDesktopSidebar pathname={pathname} allowPayments={allowPayments} brandName={resolvedBrand} brandLogoUrl={brandLogoUrl} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-border bg-surface/95 px-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            <BrandLogoMark logoUrl={brandLogoUrl} alt={resolvedBrand} size="sm" />
            <span className="hidden truncate text-sm font-semibold text-foreground sm:inline">{resolvedBrand}</span>
          </div>
          <p className="hidden truncate text-sm text-muted-foreground md:block">{t("greetingShort", { name: firstName })}</p>
          <div className="flex shrink-0 items-center gap-1.5">
            <ThemeSwitcher />
            <PortalLanguageSwitch />
          </div>
        </header>
        <main id="portal-main" className="mx-auto w-full max-w-4xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-10">
          {children}
        </main>
      </div>
      <PortalMobileBottomBar pathname={pathname} />
    </div>
  );
}
