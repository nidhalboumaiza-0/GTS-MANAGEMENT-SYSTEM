"use client";

import * as React from "react";
import { CheckCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { STUDENT_MAIL_FILTERS, type StudentEmailsBundle, type StudentMailFilter } from "../../types";

export function MailHeader({ total, unreadCount, onMarkAllRead }: { total: number; unreadCount: number; onMarkAllRead: () => Promise<void> }) {
  const t = useTranslations("emails");
  const [saving, setSaving] = React.useState(false);

  async function handleClick() {
    setSaving(true);
    await onMarkAllRead();
    setSaving(false);
  }

  return (
    <div className="flex min-h-touch flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div>
        <h3 className="text-lg font-semibold text-foreground">{t("studentTab.title")}</h3>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <span>{t("studentTab.count", { count: total })}</span>
          <span aria-hidden="true">·</span>
          {unreadCount > 0 ? (
            <span className="font-semibold text-foreground">{t("studentTab.unreadCount", { count: unreadCount })}</span>
          ) : (
            <span className="inline-flex items-center gap-1"><CheckCheck className="size-4 text-success" aria-hidden="true" />{t("studentTab.allRead")}</span>
          )}
        </p>
      </div>
      {unreadCount > 0 ? (
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={handleClick}>
          <CheckCheck className="size-4" aria-hidden="true" />
          <span>{t("read.markAll")}</span>
        </Button>
      ) : null}
    </div>
  );
}

export function MailFilters({ value, unreadCount, onChange }: { value: StudentMailFilter; unreadCount: number; onChange: (filter: StudentMailFilter) => void }) {
  const t = useTranslations("emails.list");
  return (
    <div role="group" aria-label={t("filterLabel")} className="flex flex-wrap gap-1 border-b border-border p-2">
      {STUDENT_MAIL_FILTERS.map((filter) => (
        <button
          key={filter}
          type="button"
          aria-pressed={value === filter}
          onClick={() => (value === filter ? undefined : onChange(filter))}
          className={cn(
            "inline-flex min-h-touch items-center gap-1.5 rounded-control px-3 text-sm font-medium transition-colors duration-fast outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control-sm",
            value === filter ? "bg-primary-subtle text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <span>{t(`filters.${filter}`)}</span>
          {filter === "unread" && unreadCount > 0 ? <span className="tabular-nums">{unreadCount}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function MailPager({ bundle, disabled, onChange }: { bundle: StudentEmailsBundle; disabled: boolean; onChange: (page: number) => void }) {
  const t = useTranslations("ui.pagination");
  const { page, pageSize, total } = bundle;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  return (
    <nav aria-label={t("label")} className="flex items-center justify-between gap-2 border-t border-border px-4 py-2">
      <p className="text-xs text-muted-foreground tabular-nums">
        {t.rich("range", { from: (page - 1) * pageSize + 1, to: Math.min(page * pageSize, total), total, n: (chunks) => <bdi dir="ltr">{chunks}</bdi> })}
      </p>
      <div className="flex gap-1">
        <Button type="button" variant="ghost" size="icon" aria-label={t("previous")} disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        </Button>
        <Button type="button" variant="ghost" size="icon" aria-label={t("next")} disabled={disabled || page >= totalPages} onClick={() => onChange(page + 1)}>
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
