"use client";

import {
  BookOpen,
  CheckSquare,
  Globe,
  GraduationCap,
  HeartPulse,
  Inbox,
  SlidersHorizontal,
  FileText,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const CONFIG_TABS = [
  { key: "countries", href: "/config/countries", icon: Globe },
  { key: "levels", href: "/config/levels", icon: GraduationCap },
  { key: "documentTypes", href: "/config/document-types", icon: FileText },
  { key: "requirements", href: "/config/requirements", icon: CheckSquare },
  { key: "studyFields", href: "/config/study-fields", icon: BookOpen },
  { key: "settings", href: "/config/settings", icon: SlidersHorizontal },
  { key: "inbox", href: "/config/inbox", icon: Inbox },
  { key: "replyTemplates", href: "/config/reply-templates", icon: FileText },
  { key: "health", href: "/config/health", icon: HeartPulse },
] as const;

export function ConfigSectionNav() {
  const t = useTranslations("config");
  const pathname = usePathname();

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {t("title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <nav
        aria-label={t("tabsAriaLabel")}
        className="flex flex-wrap gap-1.5 rounded-card border border-border bg-muted p-1"
      >
        {CONFIG_TABS.map((tab) => {
          const Icon = tab.icon;
          const active =
            pathname === tab.href ||
            (tab.key === "countries" && pathname === "/config");
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-touch items-center gap-2 rounded-control px-3 py-1.5 text-sm font-medium transition-colors duration-fast sm:min-h-control",
                active
                  ? "bg-surface text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{t(`tabs.${tab.key}`)}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
