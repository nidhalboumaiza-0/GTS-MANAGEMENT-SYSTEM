"use client";

import * as React from "react";
import { Briefcase, CreditCard, FileText, Home, LogOut, Settings, Stamp, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BrandLogoMark } from "@/components/layout/brand-logo";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { StudentAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { portalSignOutAction } from "../portal-actions";

const MOBILE_NAV_ITEMS = [
  { href: "/portal", key: "home", icon: Home },
  { href: "/portal/documents", key: "documents", icon: FileText },
  { href: "/portal/applications", key: "applications", icon: Briefcase },
  { href: "/portal/visa", key: "visa", icon: Stamp },
  { href: "/portal/profile", key: "profile", icon: User },
  { href: "/portal/account", key: "account", icon: Settings },
] as const;

const SIDEBAR_GROUPS = [
  { sectionKey: "overview", items: [{ href: "/portal", key: "home", icon: Home }] },
  {
    sectionKey: "journey",
    items: [
      { href: "/portal/documents", key: "documents", icon: FileText },
      { href: "/portal/applications", key: "applications", icon: Briefcase },
      { href: "/portal/visa", key: "visa", icon: Stamp },
    ],
  },
  {
    sectionKey: "account",
    items: [
      { href: "/portal/profile", key: "profile", icon: User },
      { href: "/portal/account", key: "account", icon: Settings },
    ],
  },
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
            "min-h-10 min-w-10 rounded-full px-2.5 text-xs font-semibold transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8 md:min-w-8",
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

function SidebarFooter({ firstName }: { firstName: string }) {
  const t = useTranslations("portal.nav");
  const locale = useLocale() as AppLocale;
  return (
    <div className="space-y-3 border-t border-sidebar-border p-3">
      <div className="flex items-center gap-2.5">
        <StudentAvatar name={firstName} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-sidebar-foreground">{firstName}</p>
          <p className="truncate text-xs text-muted-foreground">{t("brand")}</p>
        </div>
      </div>
      <Button type="button" variant="outline" size="sm" className="w-full justify-start" onClick={() => void portalSignOutAction({ scope: "local", locale })}>
        <LogOut className="size-4" aria-hidden="true" />
        <span>{t("signOut")}</span>
      </Button>
    </div>
  );
}

function SidebarNavGroups({ pathname, allowPayments }: { pathname: string; allowPayments: boolean }) {
  const t = useTranslations("portal.nav");
  return (
    <nav aria-label={t("ariaLabel")} className="flex-1 space-y-4 overflow-y-auto p-3">
      {SIDEBAR_GROUPS.map((group, idx) => {
        const items = group.sectionKey === "journey" && allowPayments ? [...group.items, PAYMENTS_NAV] : [...group.items];
        return (
          <div key={group.sectionKey} className={cn(idx > 0 && "border-t border-sidebar-border/70 pt-3")}>
            <ul className="space-y-0.5">
              {items.map(({ href, key, icon: Icon }) => {
                const active = isNavActive(pathname, href);
                return (
                  <li key={href}>
                    <Link href={href} aria-current={active ? "page" : undefined} className={cn("flex min-h-control-sm items-center gap-2.5 rounded-control px-3 py-2 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-muted")}>
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t(key)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function PortalDesktopSidebar({ pathname, firstName, allowPayments, brandName, brandLogoUrl }: { pathname: string; firstName: string; allowPayments: boolean; brandName: string; brandLogoUrl?: string | null }) {
  return (
    <aside className="hidden w-sidebar shrink-0 flex-col border-e border-sidebar-border bg-sidebar md:flex">
      <div className="flex h-header items-center gap-2.5 border-b border-sidebar-border px-4">
        <Link href="/portal" className="flex min-w-0 items-center gap-2.5 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <BrandLogoMark logoUrl={brandLogoUrl} alt={brandName} size="md" />
          <span className="truncate text-base font-semibold tracking-tight text-sidebar-foreground">{brandName}</span>
        </Link>
      </div>
      <SidebarNavGroups pathname={pathname} allowPayments={allowPayments} />
      <SidebarFooter firstName={firstName} />
    </aside>
  );
}

function PortalMobileBottomBar({ pathname }: { pathname: string }) {
  const t = useTranslations("portal.nav");
  return (
    <nav aria-label={t("ariaLabel")} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur md:hidden">
      <div className="grid grid-cols-6 gap-0.5 px-1 py-1">
        {MOBILE_NAV_ITEMS.map(({ href, key, icon: Icon }) => {
          const active = isNavActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-touch flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1 text-center text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-primary-subtle text-primary" : "text-muted-foreground",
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
      <PortalDesktopSidebar pathname={pathname} firstName={firstName} allowPayments={allowPayments} brandName={resolvedBrand} brandLogoUrl={brandLogoUrl} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-sticky flex h-header items-center justify-between gap-2 border-b border-border bg-surface px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            <BrandLogoMark logoUrl={brandLogoUrl} alt={resolvedBrand} size="sm" />
            <span className="hidden truncate text-sm font-semibold text-foreground sm:inline">{resolvedBrand}</span>
          </div>
          <p className="hidden truncate text-sm font-medium text-muted-foreground md:block">{t("greetingShort", { name: firstName })}</p>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeSwitcher />
            <PortalLanguageSwitch />
          </div>
        </header>
        <main id="portal-main" className="mx-auto w-full max-w-app flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-10">
          {children}
        </main>
      </div>
      <PortalMobileBottomBar pathname={pathname} />
    </div>
  );
}
