import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  AppShell,
  type NavItem,
  type SidebarCountryLink,
} from "@/components/layout/app-shell";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { AiBudgetBanner, getStaffBannerBudgetStatus } from "@/features/ai-usage";
import { AssistantSideDrawer } from "@/features/assistant";
import { LogoutButton } from "@/features/auth";
import { SyncStatusBanner } from "@/features/emails/components/sync-status-banner";
import { getEmailsToCheckCount } from "@/features/emails/queries-to-check";
import { getSyncHealthStatus } from "@/features/emails/sync-status";
import { NotificationBell } from "@/features/notifications";
import { getNotificationsSummary } from "@/features/notifications/queries";
import { GlobalStudentSearch } from "@/features/students";
import { getCatalogUpdatesCount } from "@/features/universities/suggestions-queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { redirect } from "@/i18n/navigation";
import { requireUser, type StaffSession } from "@/lib/auth";
import { getAgencyBrandingById } from "@/lib/branding/server";

function buildNavItems(
  role: StaffSession["profile"]["role"],
  toCheckCount: number,
  catalogUpdatesCount: number,
): NavItem[] {
  const navItems: NavItem[] = [
    { key: "dashboard", href: "/dashboard", icon: "dashboard", section: "overview" },
    { key: role === "admin" ? "statistics" : "myStatistics", href: "/statistics", icon: "statistics", section: "overview" },
    { key: "students", href: "/students", icon: "students", section: "files" },
    { key: "registrations", href: "/students/registrations", icon: "registrations", subItem: true, section: "files" },
    { key: "universities", href: "/universities", icon: "universities", section: "files" },
    { key: "trainingCentres", href: "/training-centres", icon: "trainingCentres", section: "files" },
    { key: "catalogUpdates", href: "/catalog/updates", icon: "catalogUpdates", subItem: true, badge: catalogUpdatesCount, section: "files" },
    { key: "digest", href: "/digest", icon: "digest", section: "communications" },
    { key: "emailsToCheck", href: "/emails/to-check", icon: "emailsToCheck", badge: toCheckCount, section: "communications" },
  ];
  if (role === "admin") {
    navItems.push({ key: "emails", href: "/emails", icon: "emails", subItem: true, section: "communications" });
  }
  navItems.push({ key: "assistant", href: "/assistant", icon: "assistant", section: "communications" });
  if (role === "admin") {
    navItems.push(
      { key: "staff", href: "/staff", icon: "staff", section: "admin" },
      { key: "config", href: "/config", icon: "config", section: "admin" },
      { key: "branding", href: "/config/branding", icon: "branding", subItem: true, section: "admin" },
      { key: "inboxSync", href: "/config/inbox", icon: "inboxSync", subItem: true, section: "admin" },
      { key: "replyTemplates", href: "/config/reply-templates", icon: "replyTemplates", subItem: true, section: "admin" },
      { key: "systemHealth", href: "/config/health", icon: "systemHealth", subItem: true, section: "admin" },
    );
  }
  return navItems;
}

async function fetchSidebarCountryLinks(
  session: StaffSession,
  locale: AppLocale,
): Promise<SidebarCountryLink[]> {
  const col = locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
  const { data } = await session.supabase
    .from("countries")
    .select("code, name_fr, name_en, name_ar")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name_en", { ascending: true });
  return (data ?? []).map((c) => ({ code: c.code, name: c[col] }));
}

export default async function ProtectedAppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);

  const session = await requireUser({ locale: activeLocale });
  const branding = await getAgencyBrandingById(session.profile.agency_id);
  if (session.profile.role === "admin" && !branding.onboardingCompleted) {
    redirect({ href: "/onboarding", locale: activeLocale });
  }
  const [tAuth, countryLinks, budgetBanner, notificationsSummary, toCheckCount, catalogUpdatesCount, syncStatus] = await Promise.all([
    getTranslations("auth"),
    fetchSidebarCountryLinks(session, activeLocale),
    getStaffBannerBudgetStatus(),
    getNotificationsSummary(activeLocale),
    getEmailsToCheckCount(session.supabase, session.user.id, session.profile.role),
    getCatalogUpdatesCount(session.supabase),
    getSyncHealthStatus(),
  ]);

  const sidebarFooter = (
    <div className="space-y-3 text-start">
      <div className="space-y-0.5">
        <p className="truncate text-sm font-medium text-sidebar-foreground">{session.profile.full_name}</p>
        <p className="text-xs text-muted-foreground">{tAuth(`roles.${session.profile.role}`)}</p>
      </div>
      <ThemeSwitcher variant="segmented" className="lg:hidden" />
      <LogoutButton className="w-full justify-start" />
    </div>
  );

  return (
    <AppShell
      navItems={buildNavItems(session.profile.role, toCheckCount, catalogUpdatesCount)}
      countryLinks={countryLinks}
      searchSlot={<GlobalStudentSearch isAdmin={session.profile.role === "admin"} />}
      notificationsSlot={<div className="flex items-center gap-1.5"><AssistantSideDrawer /><NotificationBell initialSummary={notificationsSummary} /></div>}
      sidebarFooter={sidebarFooter}
      brandName={branding.saasName || branding.name}
      brandLogoUrl={branding.logoUrl}
    >
      <AiBudgetBanner status={budgetBanner} isAdmin={session.profile.role === "admin"} />
      {session.profile.role === "admin" ? <SyncStatusBanner status={syncStatus} isAdmin /> : null}
      {children}
    </AppShell>
  );
}
