"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { EmptyState } from "./empty-state";
import { Pagination } from "./pagination";
import { Skeleton } from "./skeleton";
import { useClientPagination } from "./use-pagination";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  numeric?: boolean;
  hideLabelOnMobile?: boolean;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  caption?: string;
  className?: string;
  /** Paginate the rows in memory, this many per page. Leave out for server-paginated lists. */
  pageSize?: number;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("a, button, input, select, textarea, label, [role='button']"));
}

function DesktopTableHead<T>({ columns }: { columns: DataTableColumn<T>[] }) {
  return (
    <thead className="border-b border-border bg-muted/60 text-xs font-semibold text-muted-foreground">
      <tr>
        {columns.map((col) => (
          <th
            key={col.key}
            scope="col"
            className={cn(
              "px-4 py-3 text-start font-semibold whitespace-nowrap",
              col.numeric && "tabular-nums",
            )}
          >
            {col.header}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function DesktopTable<T>({
  columns,
  rows,
  getRowKey,
  onRowClick,
  caption,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  caption?: string;
}) {
  return (
    <div className="hidden overflow-x-auto rounded-card border border-border bg-card shadow-sm md:block">
      <table className="w-full border-collapse text-start text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <DesktopTableHead columns={columns} />
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr
              key={getRowKey(row)}
              onClick={onRowClick ? (e) => { if (!isInteractiveTarget(e.target)) onRowClick(row); } : undefined}
              className={cn("transition-colors duration-fast hover:bg-muted/40", onRowClick && "cursor-pointer")}
            >
              {columns.map((col) => (
                <td key={col.key} className={cn("px-4 py-3 text-start align-middle text-foreground", col.numeric && "tabular-nums")}>
                  {col.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileCardList<T>({
  columns,
  rows,
  getRowKey,
  onRowClick,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
}) {
  return (
    <ul className="space-y-3 md:hidden">
      {rows.map((row) => (
        <li
          key={getRowKey(row)}
          onClick={onRowClick ? (e) => { if (!isInteractiveTarget(e.target)) onRowClick(row); } : undefined}
          className={cn("rounded-card border border-border bg-card p-4 shadow-sm", onRowClick && "cursor-pointer hover:border-primary-border")}
        >
          <dl className="space-y-2.5">
            {columns.map((col) => (
              <div
                key={col.key}
                className="flex items-start justify-between gap-3 text-sm"
              >
                {!col.hideLabelOnMobile ? (
                  <dt className="text-xs font-medium text-muted-foreground">
                    {col.header}
                  </dt>
                ) : null}
                <dd
                  className={cn(
                    "text-end font-medium text-foreground",
                    col.hideLabelOnMobile && "w-full text-start font-semibold",
                    col.numeric && "tabular-nums",
                  )}
                >
                  {col.cell(row)}
                </dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  onRowClick,
  loading = false,
  emptyTitle,
  emptyDescription,
  emptyAction,
  caption,
  className,
  pageSize,
}: DataTableProps<T>) {
  const t = useTranslations("ui.dataTable");
  const { pageItems, pagination } = useClientPagination(rows, pageSize ?? Math.max(rows.length, 1));
  const visibleRows = pageSize ? pageItems : rows;

  if (loading) {
    return (
      <div className={cn("space-y-3", className)} aria-busy="true">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        title={emptyTitle ?? t("emptyTitle")}
        description={emptyDescription ?? t("emptyDescription")}
        action={emptyAction}
        className={className}
      />
    );
  }

  return (
    <div className={cn("w-full", className)}>
      <DesktopTable columns={columns} rows={visibleRows} getRowKey={getRowKey} onRowClick={onRowClick} caption={caption} />
      <MobileCardList columns={columns} rows={visibleRows} getRowKey={getRowKey} onRowClick={onRowClick} />
      {pageSize ? <Pagination {...pagination} className="mt-4" /> : null}
    </div>
  );
}
