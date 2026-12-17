import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppShell, type NavItem } from "@/components/layout/app-shell";
import { LogoutButton } from "@/features/auth";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export default async function ProtectedAppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  setRequestLocale(activeLocale);

  const session = await requireUser({ locale: activeLocale });
  const tAuth = await getTranslations("auth");

  const navItems: NavItem[] = [
    { key: "home", href: "/", icon: "home" },
    { key: "students", href: "/dev/preview", icon: "students", active: false },
  ];

  if (session.profile.role === "admin") {
    navItems.push(
      { key: "staff", href: "/staff", icon: "staff" },
      { key: "dashboard", href: "/dev/preview", icon: "dashboard", active: false },
      { key: "config", href: "/dev/preview", icon: "config", active: false },
    );
  }

  if (process.env.NODE_ENV === "development") {
    navItems.push({ key: "preview", href: "/dev/preview", icon: "preview" });
  }

  const sidebarFooter = (
    <div className="space-y-3 text-start">
      <div className="space-y-0.5">
        <p className="truncate text-sm font-medium text-sidebar-foreground">
          {session.profile.full_name}
        </p>
        <p className="text-xs text-muted-foreground">
          {tAuth(`roles.${session.profile.role}`)}
        </p>
      </div>
      <LogoutButton className="w-full justify-start" />
    </div>
  );

  return (
    <AppShell navItems={navItems} sidebarFooter={sidebarFooter}>
      {children}
    </AppShell>
  );
}
