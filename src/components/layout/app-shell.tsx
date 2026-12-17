"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  Eye,
  GraduationCap,
  Home,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LanguageSwitcher } from "./language-switcher";

export interface NavItem {
  key: "home" | "students" | "staff" | "dashboard" | "config" | "preview";
  href: string;
  icon: "home" | "students" | "staff" | "dashboard" | "config" | "preview";
  active?: boolean;
}

const iconMap = {
  home: Home,
  students: Users,
  staff: UserCog,
  dashboard: LayoutDashboard,
  config: Settings,
  preview: Eye,
};

interface AppShellProps {
  children: React.ReactNode;
  navItems?: NavItem[];
  searchSlot?: React.ReactNode;
  sidebarFooter?: React.ReactNode;
}

function SidebarNavList({
  items,
  pathname,
  onNavigate,
}: {
  items: NavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations("shell.nav");

  return (
    <ul className="space-y-1.5">
      {items.map((item) => {
        const Icon = iconMap[item.icon];
        const isActive =
          item.active ??
          (item.href === "/"
            ? pathname === "/"
            : pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-h-touch items-center gap-3 rounded-control px-3 py-2 text-sm font-medium transition-colors duration-fast sm:min-h-control",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground hover:bg-muted",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t(item.key)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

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

export function AppShell({
  children,
  navItems,
  searchSlot,
  sidebarFooter,
}: AppShellProps) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const defaultItems: NavItem[] = [
    { key: "home", href: "/", icon: "home" },
    { key: "students", href: "/dev/preview", icon: "students", active: false },
    { key: "dashboard", href: "/dev/preview", icon: "dashboard", active: false },
    { key: "config", href: "/dev/preview", icon: "config", active: false },
  ];

  if (process.env.NODE_ENV === "development") {
    defaultItems.push({ key: "preview", href: "/dev/preview", icon: "preview" });
  }

  const items: NavItem[] = navItems ?? defaultItems;

  const resolvedSearch = searchSlot ?? <DefaultSearchSlot />;

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-toast focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        {t("skipToContent")}
      </a>

      {/* Desktop Sidebar */}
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
        <nav className="flex-1 p-3">
          <SidebarNavList items={items} pathname={pathname} />
        </nav>
        {sidebarFooter ? (
          <div className="border-t border-sidebar-border p-3">
            {sidebarFooter}
          </div>
        ) : null}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-sticky border-b border-border bg-surface">
          <div className="flex min-h-header flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <div className="flex items-center gap-2 lg:hidden">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("openMenu")}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen(true)}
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

        <main
          id="main-content"
          className="mx-auto w-full max-w-app flex-1 p-4 sm:p-6"
        >
          {children}
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      <DialogPrimitive.Root
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-overlay bg-scrim lg:hidden" />
          <DialogPrimitive.Content
            aria-label={t("navigation")}
            className="fixed inset-y-0 start-0 z-modal flex w-sidebar max-w-full flex-col border-e border-sidebar-border bg-sidebar text-start text-sidebar-foreground shadow-lg outline-none lg:hidden"
          >
            <div className="flex h-header items-center justify-between gap-2 border-b border-sidebar-border px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
                  <GraduationCap className="size-5" aria-hidden="true" />
                </div>
                <DialogPrimitive.Title className="text-base font-semibold text-sidebar-foreground">
                  {t("appName")}
                </DialogPrimitive.Title>
              </div>
              <DialogPrimitive.Close asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("closeMenu")}
                >
                  <X className="size-5" aria-hidden="true" />
                </Button>
              </DialogPrimitive.Close>
            </div>
            <nav className="flex-1 overflow-y-auto p-3">
              <SidebarNavList
                items={items}
                pathname={pathname}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </nav>
            {sidebarFooter ? (
              <div className="border-t border-sidebar-border p-3">
                {sidebarFooter}
              </div>
            ) : null}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
