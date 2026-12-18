"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useHasMounted } from "@/components/charts/motion";
import { cn } from "@/lib/utils";

export type ChartConfig = Record<string, { label: string; color?: string }>;

export function ChartTooltipSurface({
  title,
  items,
}: {
  title?: React.ReactNode;
  items: Array<{ label: string; value: string; colorClass?: string }>;
}) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-card border border-border bg-surface px-3 py-2 text-xs shadow-md">
      {title ? <p className="mb-1 font-semibold text-foreground">{title}</p> : null}
      <div className="space-y-1">
        {items.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              {item.colorClass ? <span className={cn("size-2 rounded-full", item.colorClass)} aria-hidden="true" /> : null}
              <span>{item.label}</span>
            </span>
            <span className="font-semibold tabular-nums text-foreground">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SrChartTable({
  title,
  rows,
  columns,
}: {
  title: string;
  rows: Array<{ label: string; value: string }>;
  columns?: [string, string];
}) {
  return (
    <table className="sr-only">
      <caption>{title}</caption>
      {columns ? (
        <thead>
          <tr>
            <th scope="col">{columns[0]}</th>
            <th scope="col">{columns[1]}</th>
          </tr>
        </thead>
      ) : null}
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <td>{row.label}</td>
            <td>{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ChartCardContainer({
  title,
  action,
  srSummaryRows,
  srColumns,
  emptyText,
  hasData,
  chartHeightClass = "h-56",
  figureRef,
  className,
  children,
  footer,
}: {
  title: string;
  action?: React.ReactNode;
  srSummaryRows?: Array<{ label: string; value: string }>;
  srColumns?: [string, string];
  emptyText: string;
  hasData: boolean;
  chartHeightClass?: string;
  figureRef?: React.RefObject<HTMLElement | null>;
  className?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const mounted = useHasMounted();

  return (
    <Card className={className}>
      <figure ref={figureRef} aria-label={title} className="m-0 flex h-full flex-col">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
          <figcaption><CardTitle className="text-base">{title}</CardTitle></figcaption>
          {action}
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-3">
          {!hasData ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{emptyText}</p>
          ) : !mounted ? (
            <Skeleton className={cn("w-full rounded-control", chartHeightClass)} />
          ) : (
            <>
              <div className={cn("w-full min-w-0", chartHeightClass)} dir="ltr">{children}</div>
              {footer}
            </>
          )}
          {hasData && srSummaryRows && srSummaryRows.length > 0 ? <SrChartTable title={title} rows={srSummaryRows} columns={srColumns} /> : null}
        </CardContent>
      </figure>
    </Card>
  );
}
