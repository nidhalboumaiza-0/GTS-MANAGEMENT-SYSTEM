"use client";

import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  FileText,
  HeartPulse,
  Inbox,
  LayoutDashboard,
  Mail,
  MailWarning,
  MessageSquare,
  Palette,
  RefreshCw,
  Settings,
  UserCog,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type NavSectionKey = "overview" | "files" | "communications" | "admin";

export interface NavItem {
  key: "students" | "registrations" | "universities" | "trainingCentres" | "catalogUpdates" | "digest" | "emails" | "emailsToCheck" | "inboxSync" | "replyTemplates" | "staff" | "dashboard" | "statistics" | "myStatistics" | "config" | "branding" | "aiUsage" | "systemHealth" | "assistant";
  href: string;
  icon: "students" | "registrations" | "universities" | "trainingCentres" | "catalogUpdates" | "digest" | "emails" | "emailsToCheck" | "inboxSync" | "replyTemplates" | "staff" | "dashboard" | "statistics" | "config" | "branding" | "aiUsage" | "systemHealth" | "assistant";
  active?: boolean;
  subItem?: boolean;
  badge?: number;
  section?: NavSectionKey;
}

const iconMap = {
  students: Users,
  registrations: CalendarDays,
  universities: Building2,
  trainingCentres: Briefcase,
  catalogUpdates: RefreshCw,
  digest: Inbox,
  emails: Mail,
  emailsToCheck: MailWarning,
  inboxSync: Inbox,
  replyTemplates: FileText,
  staff: UserCog,
  dashboard: LayoutDashboard,
  statistics: BarChart3,
  config: Settings,
  branding: Palette,
  aiUsage: Activity,
  systemHealth: HeartPulse,
  assistant: MessageSquare,
};

const CONFIG_SUB_PATHS = ["/config/branding", "/config/ai-usage", "/config/inbox", "/config/reply-templates", "/config/health"];

function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.active !== undefined) return item.active;
  if (item.href === "/students") {
    return pathname === "/students" || (pathname.startsWith("/students/") && !pathname.startsWith("/students/registrations"));
  }
  if (item.href === "/emails") return pathname === "/emails";
  if (item.href === "/config") {
    return pathname === "/config" || (pathname.startsWith("/config/") && !CONFIG_SUB_PATHS.some((p) => pathname.startsWith(p)));
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function groupBySection(items: NavItem[]): Array<{ section: NavSectionKey | null; items: NavItem[] }> {
  const groups: Array<{ section: NavSectionKey | null; items: NavItem[] }> = [];
  for (const item of items) {
    const key = item.section ?? null;
    const last = groups[groups.length - 1];
    if (last && last.section === key) last.items.push(item);
    else groups.push({ section: key, items: [item] });
  }
  return groups;
}

function SidebarNavLink({ item, pathname, onNavigate }: { item: NavItem; pathname: string; onNavigate?: () => void }) {
  const t = useTranslations("shell.nav");
  const Icon = iconMap[item.icon];
  const isActive = isNavItemActive(item, pathname);
  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={isActive ? "page" : undefined}
        title={item.key === "catalogUpdates" ? t("catalogUpdatesTooltip") : undefined}
        className={cn(
          "flex min-h-touch items-center gap-2.5 rounded-control py-1.5 font-medium transition-colors duration-fast sm:min-h-control-sm",
          item.subItem ? "ps-8 pe-3 text-xs" : "px-3 text-sm",
          isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-muted",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 truncate">{t(item.key)}</span>
        {typeof item.badge === "number" && item.badge > 0 ? <Badge tone="warning" className="px-1.5 py-0 text-xs tabular-nums">{item.badge}</Badge> : null}
      </Link>
    </li>
  );
}

export function SidebarNavList({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate?: () => void }) {
  const tSec = useTranslations("shell.sections");
  const groups = groupBySection(items);

  return (
    <div className="space-y-4">
      {groups.map((group, idx) => (
        <div key={group.section ?? `g-${idx}`} className={cn(idx > 0 && "border-t border-sidebar-border/70 pt-3")}>
          {group.section ? <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tSec(group.section)}</p> : null}
          <ul className="space-y-0.5">
            {group.items.map((item) => <SidebarNavLink key={item.key} item={item} pathname={pathname} onNavigate={onNavigate} />)}
          </ul>
        </div>
      ))}
    </div>
  );
}
