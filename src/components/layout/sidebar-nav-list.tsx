"use client";

import {
  Activity,
  BarChart3,
  Building2,
  CalendarDays,
  FileText,
  HeartPulse,
  Inbox,
  LayoutDashboard,
  Mail,
  MailWarning,
  MessageSquare,
  RefreshCw,
  Settings,
  UserCog,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export interface NavItem {
  key: "students" | "registrations" | "universities" | "catalogUpdates" | "digest" | "emails" | "emailsToCheck" | "inboxSync" | "replyTemplates" | "staff" | "dashboard" | "statistics" | "myStatistics" | "config" | "aiUsage" | "systemHealth" | "assistant";
  href: string;
  icon: "students" | "registrations" | "universities" | "catalogUpdates" | "digest" | "emails" | "emailsToCheck" | "inboxSync" | "replyTemplates" | "staff" | "dashboard" | "statistics" | "config" | "aiUsage" | "systemHealth" | "assistant";
  active?: boolean;
  subItem?: boolean;
  badge?: number;
}

const iconMap = {
  students: Users,
  registrations: CalendarDays,
  universities: Building2,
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
  aiUsage: Activity,
  systemHealth: HeartPulse,
  assistant: MessageSquare,
};

const CONFIG_SUB_PATHS = ["/config/ai-usage", "/config/inbox", "/config/reply-templates", "/config/health"];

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

export function SidebarNavList({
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
        const isActive = isNavItemActive(item, pathname);
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              title={item.key === "catalogUpdates" ? t("catalogUpdatesTooltip") : undefined}
              className={cn(
                "flex min-h-touch items-center gap-3 rounded-control py-2 font-medium transition-colors duration-fast sm:min-h-control",
                item.subItem ? "ps-8 pe-3 text-xs" : "px-3 text-sm",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground hover:bg-muted",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 truncate">{t(item.key)}</span>
              {typeof item.badge === "number" && item.badge > 0 ? (
                <Badge tone="warning" className="px-1.5 py-0 text-xs tabular-nums">{item.badge}</Badge>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
