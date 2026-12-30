"use client";

import * as React from "react";
import { Building2, Eye, GraduationCap, LayoutDashboard, Menu, ShieldCheck, UserCog, Users, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { Button } from "@/components/ui/button";
import { LogoutButton } from "@/features/auth";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const SA_NAV = [
  { href: "/super-admin", key: "overview", icon: LayoutDashboard },
  { href: "/super-admin/agencies", key: "agencies", icon: Building2 },
  { href: "/super-admin/directors", key: "directors", icon: UserCog },
  { href: "/super-admin/employees", key: "employees", icon: Users },
  { href: "/super-admin/students", key: "students", icon: GraduationCap },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/super-admin") return pathname === "/super-admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const t = useTranslations("superAdmin.nav");
  return (
    <nav aria-label={t("ariaLabel")} className="space-y-1">
      {SA_NAV.map(({ href, key, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-touch items-center gap-2.5 rounded-control px-3 py-2 text-sm font-medium transition-colors duration-fast sm:min-h-control-sm",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-muted",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t(key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBrand() {
  const t = useTranslations("superAdmin");
  return (
    <div className="flex h-header items-center gap-2.5 border-b border-sidebar-border px-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
        <ShieldCheck className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-sidebar-foreground">{t("brand")}</p>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Eye className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{t("readOnlyBadge")}</span>
        </p>
      </div>
    </div>
  );
}

export function SuperAdminShell({ email, children }: { email: string; children: React.ReactNode }) {
  const t = useTranslations("superAdmin");
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="hidden w-sidebar shrink-0 flex-col border-e border-sidebar-border bg-sidebar lg:flex">
        <SidebarBrand />
        <div className="flex-1 p-3"><NavLinks pathname={pathname} /></div>
        <div className="space-y-3 border-t border-sidebar-border p-3">
          <p className="truncate text-xs text-muted-foreground" dir="ltr">{email}</p>
          <LogoutButton className="w-full justify-start" />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-sticky flex h-header items-center justify-between gap-2 border-b border-border bg-surface px-3 sm:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <Button type="button" variant="outline" size="icon" aria-label={t("nav.ariaLabel")} onClick={() => setMenuOpen((o) => !o)}>
              {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
            </Button>
            <span className="truncate text-sm font-semibold text-foreground">{t("brand")}</span>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-2.5 py-1 text-xs font-medium text-muted-foreground lg:inline-flex">
            <Eye className="size-3.5" aria-hidden="true" />
            <span>{t("readOnlyHeaderNote")}</span>
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <ThemeSwitcher />
            <LanguageSwitcher />
          </div>
        </header>
        {menuOpen ? (
          <div className="border-b border-border bg-surface p-3 lg:hidden">
            <NavLinks pathname={pathname} onNavigate={() => setMenuOpen(false)} />
            <div className="mt-3 border-t border-border pt-3">
              <LogoutButton className="w-full justify-start" />
            </div>
          </div>
        ) : null}
        <main className="mx-auto w-full max-w-app flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
