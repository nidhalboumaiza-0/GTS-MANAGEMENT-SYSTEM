"use client";

import * as React from "react";
import { GraduationCap, Menu, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LanguageSwitcher } from "./language-switcher";
import { MobileNavDrawer } from "./mobile-nav-drawer";
import {
  SidebarCountriesList,
  type SidebarCountryLink,
} from "./sidebar-countries-list";
import { SidebarNavList, type NavItem } from "./sidebar-nav-list";

export type { NavItem, SidebarCountryLink };

export function DefaultSearchSlot() {
  const t = useTranslations("shell");
  return (
    <div className="relative w-full max-w-md">
      <Search
        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        aria-label={t("searchLabel")}
        placeholder={t("searchPlaceholder")}
        className="ps-9"
      />
    </div>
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
    <aside
      aria-label={t("navigation")}
      className="hidden w-sidebar shrink-0 flex-col border-e border-sidebar-border bg-sidebar lg:flex"
    >
      <div className="flex h-header items-center gap-2.5 border-b border-sidebar-border px-4">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
          <GraduationCap className="size-5" aria-hidden="true" />
        </div>
        <span className="truncate text-base font-semibold text-sidebar-foreground">
          {t("appName")}
        </span>
      </div>
      <nav className="flex-1 overflow-y-auto p-3">
        <SidebarNavList items={items} pathname={pathname} />
        <SidebarCountriesList countries={countryLinks} pathname={pathname} />
      </nav>
      {sidebarFooter ? (
        <div className="border-t border-sidebar-border p-3">{sidebarFooter}</div>
      ) : null}
    </aside>
  );
}

function AppHeader({
  resolvedSearch,
  mobileMenuOpen,
  onOpenMobileMenu,
}: {
  resolvedSearch: React.ReactNode;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
}) {
  const t = useTranslations("shell");
  return (
    <header className="sticky top-0 z-sticky border-b border-border bg-surface">
      <div className="flex min-h-header flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <div className="flex items-center gap-2 lg:hidden">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("openMenu")}
            aria-expanded={mobileMenuOpen}
            onClick={onOpenMobileMenu}
          >
            <Menu className="size-5" aria-hidden="true" />
          </Button>
          <span className="text-sm font-semibold text-foreground sm:text-base">
            {t("appName")}
          </span>
        </div>
        <div className="hidden flex-1 lg:block">{resolvedSearch}</div>
        <div className="ms-auto">
          <LanguageSwitcher />
        </div>
      </div>
      <div className="border-t border-border px-4 py-2.5 lg:hidden">
        {resolvedSearch}
      </div>
    </header>
  );
}

function getDefaultNavItems(): NavItem[] {
  const items: NavItem[] = [
    { key: "home", href: "/", icon: "home" },
    { key: "students", href: "/dev/preview", icon: "students", active: false },
    { key: "dashboard", href: "/dev/preview", icon: "dashboard", active: false },
    { key: "config", href: "/dev/preview", icon: "config", active: false },
  ];
  if (process.env.NODE_ENV === "development") {
    items.push({ key: "preview", href: "/dev/preview", icon: "preview" });
  }
  return items;
}

export function AppShell({
  children,
  navItems,
  countryLinks,
  searchSlot,
  sidebarFooter,
}: {
  children: React.ReactNode;
  navItems?: NavItem[];
  countryLinks?: SidebarCountryLink[];
  searchSlot?: React.ReactNode;
  sidebarFooter?: React.ReactNode;
}) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const items = navItems ?? getDefaultNavItems();
  const resolvedSearch = searchSlot ?? <DefaultSearchSlot />;

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-toast focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        {t("skipToContent")}
      </a>
      <DesktopSidebar items={items} countryLinks={countryLinks} pathname={pathname} sidebarFooter={sidebarFooter} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          resolvedSearch={resolvedSearch}
          mobileMenuOpen={mobileMenuOpen}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
        <main id="main-content" className="mx-auto w-full max-w-app flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
      <MobileNavDrawer
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        items={items}
        countryLinks={countryLinks}
        pathname={pathname}
        sidebarFooter={sidebarFooter}
      />
    </div>
  );
}
