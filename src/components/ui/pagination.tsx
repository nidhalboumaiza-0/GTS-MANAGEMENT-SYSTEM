"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type PageItem = number | "ellipsis-start" | "ellipsis-end";

/** Pages to show: first, last, current and its neighbours, with ellipses in between. */
export function getPageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const start = Math.max(2, Math.min(page - 1, totalPages - 4));
  const end = Math.min(totalPages - 1, Math.max(page + 1, 5));
  const items: PageItem[] = [1];
  if (start > 2) items.push("ellipsis-start");
  for (let p = start; p <= end; p += 1) items.push(p);
  if (end < totalPages - 1) items.push("ellipsis-end");
  items.push(totalPages);
  return items;
}

export interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems?: number;
  pageSize?: number;
  /** Link mode: the href of a page (server-paginated lists, kept in the URL). */
  getHref?: (page: number) => string;
  /** Button mode: in-memory lists. */
  onPageChange?: (page: number) => void;
  className?: string;
}

const ITEM_CLASS =
  "inline-flex min-h-touch min-w-touch items-center justify-center gap-1.5 rounded-control px-2.5 text-sm font-medium tabular-nums transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:min-h-control sm:min-w-control";

function PageControl({
  target,
  current = false,
  disabled = false,
  label,
  getHref,
  onPageChange,
  children,
}: {
  target: number;
  current?: boolean;
  disabled?: boolean;
  label?: string;
  getHref?: (page: number) => string;
  onPageChange?: (page: number) => void;
  children: React.ReactNode;
}) {
  const className = cn(
    ITEM_CLASS,
    current
      ? "bg-primary text-primary-foreground shadow-sm"
      : "text-foreground hover:bg-muted",
    disabled && "pointer-events-none opacity-40",
  );
  if (disabled || current || !getHref) {
    return (
      <button
        type="button"
        className={className}
        disabled={disabled}
        aria-current={current ? "page" : undefined}
        aria-label={label}
        onClick={current || disabled ? undefined : () => onPageChange?.(target)}
      >
        {children}
      </button>
    );
  }
  return (
    <Link href={getHref(target)} className={className} aria-label={label}>
      {children}
    </Link>
  );
}

function PageNumbers({
  page,
  totalPages,
  getHref,
  onPageChange,
}: Pick<PaginationProps, "page" | "totalPages" | "getHref" | "onPageChange">) {
  const t = useTranslations("ui.pagination");
  return (
    <div className="hidden items-center gap-1 sm:flex">
      {getPageItems(page, totalPages).map((item) =>
        typeof item === "number" ? (
          <PageControl key={item} target={item} current={item === page} label={t("goTo", { page: item })} getHref={getHref} onPageChange={onPageChange}>
            {item}
          </PageControl>
        ) : (
          <span key={item} className="px-1 text-sm text-muted-foreground" aria-hidden="true">
            …
          </span>
        ),
      )}
    </div>
  );
}

/** Numbered pagination with range summary, shared by every list of the app. */
export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  getHref,
  onPageChange,
  className,
}: PaginationProps) {
  const t = useTranslations("ui.pagination");
  if (totalPages <= 1) return null;
  const from = pageSize ? (page - 1) * pageSize + 1 : undefined;
  const to = pageSize && totalItems !== undefined ? Math.min(page * pageSize, totalItems) : undefined;
  const control = { getHref, onPageChange };

  return (
    <nav
      aria-label={t("label")}
      className={cn("flex flex-col items-center justify-between gap-3 border-t border-border pt-4 sm:flex-row", className)}
    >
      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        {from !== undefined && to !== undefined && totalItems !== undefined
          ? t("range", { from, to, total: totalItems })
          : t("pageOf", { page, totalPages })}
      </p>
      <div className="flex items-center gap-1">
        <PageControl target={page - 1} disabled={page <= 1} label={t("previous")} {...control}>
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          <span className="hidden md:inline">{t("previous")}</span>
        </PageControl>
        <span className="px-2 text-sm font-medium tabular-nums sm:hidden">
          {t("compact", { page, totalPages })}
        </span>
        <PageNumbers page={page} totalPages={totalPages} getHref={getHref} onPageChange={onPageChange} />
        <PageControl target={page + 1} disabled={page >= totalPages} label={t("next")} {...control}>
          <span className="hidden md:inline">{t("next")}</span>
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
        </PageControl>
      </div>
    </nav>
  );
}
