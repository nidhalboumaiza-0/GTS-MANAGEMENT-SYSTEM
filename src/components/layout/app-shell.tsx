"use client";

import * as React from "react";
import { GraduationCap, Menu, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link, usePathname } from "@/i18n/navigation";
import { LanguageSwitcher } from "./language-switcher";
import { MobileNavDrawer } from "./mobile-nav-drawer";
import { SidebarCountriesList, type SidebarCountryLink } from "./sidebar-countries-list";
import { SidebarNavList, type NavItem } from "./sidebar-nav-list";
import { ThemeSwitcher } from "./theme-switcher";

export type { NavItem, SidebarCountryLink };

export function DefaultSearchSlot() {
  const t = useTranslations("shell");
  return (
    <Link
      href="/students"
      aria-label={t("searchLabel")}
      className="inline-flex h-control-md items-center gap-2 rounded-full border border-border bg-surface-muted px-3 text-sm text-muted-foreground sm:gts-search-pill"
    >
      <Search className="size-4 shrink-0" aria-hidden="true" />
      <span className="hidden truncate sm:inline">{t("searchPlaceholder")}</span>
    </Link>
  );
}

function DesktopSidebar({
  items,
  countryLinks,
  pathname,
  sidebarFooter,
}: {
  items: NavItem[];
  countryLinks?: SidebarCountryLink[];
  pathname: string;
  sidebarFooter?: React.ReactNode;
}) {
  const t = useTranslations("shell");
  return (
    <aside aria-label={t("navigation")} className="hidden w-sidebar shrink-0 flex-col border-e border-sidebar-border bg-sidebar lg:flex">
      <div className="flex h-header items-center border-b border-sidebar-border px-4">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
            <GraduationCap className="size-5" aria-hidden="true" />
          </div>
          <span className="truncate text-base font-semibold text-sidebar-foreground">{t("appName")}</span>
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto p-3">
        <SidebarNavList items={items} pathname={pathname} />
        <SidebarCountriesList countries={countryLinks} pathname={pathname} />
      </nav>
      {sidebarFooter ? <div className="border-t border-sidebar-border p-3">{sidebarFooter}</div> : null}
    </aside>
  );
}

function AppHeader({
  resolvedSearch,
  notificationsSlot,
  mobileMenuOpen,
  onOpenMobileMenu,
}: {
  resolvedSearch: React.ReactNode;
  notificationsSlot?: React.ReactNode;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
}) {
  const t = useTranslations("shell");
  return (
    <header className="sticky top-0 z-sticky border-b border-border bg-surface">
      <div className="flex h-header items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 lg:hidden">
          <Button type="button" variant="outline" size="icon" aria-label={t("openMenu")} aria-expanded={mobileMenuOpen} onClick={onOpenMobileMenu}>
            <Menu className="size-5" aria-hidden="true" />
          </Button>
          <Link href="/dashboard" aria-label={t("appName")} className="flex min-w-0 items-center gap-2 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
              <GraduationCap className="size-4" aria-hidden="true" />
            </span>
            <span className="hidden truncate text-sm font-semibold text-foreground sm:inline">{t("appName")}</span>
          </Link>
        </div>
        <div className="ms-auto flex items-center gap-1.5 sm:ms-0 sm:flex-1 sm:justify-between sm:gap-2">
          {resolvedSearch}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {notificationsSlot}
            <ThemeSwitcher />
            <LanguageSwitcher />
          </div>
        </div>
      </div>
    </header>
  );
}

function getDefaultNavItems(): NavItem[] {
  return [
    { key: "dashboard", href: "/dev/preview", icon: "dashboard", active: false },
    { key: "statistics", href: "/dev/preview", icon: "statistics", active: false },
    { key: "students", href: "/dev/preview", icon: "students", active: false },
    { key: "config", href: "/dev/preview", icon: "config", active: false },
  ];
}

export function AppShell({
  children,
  navItems,
  countryLinks,
  searchSlot,
  notificationsSlot,
  sidebarFooter,
}: {
  children: React.ReactNode;
  navItems?: NavItem[];
  countryLinks?: SidebarCountryLink[];
  searchSlot?: React.ReactNode;
  notificationsSlot?: React.ReactNode;
  sidebarFooter?: React.ReactNode;
}) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const items = navItems ?? getDefaultNavItems();
  const resolvedSearch = searchSlot ?? <DefaultSearchSlot />;

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-toast focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground">
        {t("skipToContent")}
      </a>
      <DesktopSidebar items={items} countryLinks={countryLinks} pathname={pathname} sidebarFooter={sidebarFooter} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader resolvedSearch={resolvedSearch} notificationsSlot={notificationsSlot} mobileMenuOpen={mobileMenuOpen} onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main id="main-content" className="mx-auto w-full max-w-app flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
      <MobileNavDrawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} items={items} countryLinks={countryLinks} pathname={pathname} sidebarFooter={sidebarFooter} />
    </div>
  );
}
