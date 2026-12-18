"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./card";
import { Skeleton } from "./skeleton";

export type ChartTone = "chart-1" | "chart-2" | "chart-3" | "chart-4" | "chart-5";

export interface ChartDatum {
  id: string;
  label: string;
  value: number;
  tone?: ChartTone;
}

interface ChartWrapperProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  data?: ChartDatum[];
  loading?: boolean;
  emptyText?: string;
  children?: React.ReactNode;
  className?: string;
}

const fillClassMap: Record<ChartTone, string> = {
  "chart-1": "fill-chart-1",
  "chart-2": "fill-chart-2",
  "chart-3": "fill-chart-3",
  "chart-4": "fill-chart-4",
  "chart-5": "fill-chart-5",
};

const swatchClassMap: Record<ChartTone, string> = {
  "chart-1": "bg-chart-1",
  "chart-2": "bg-chart-2",
  "chart-3": "bg-chart-3",
  "chart-4": "bg-chart-4",
  "chart-5": "bg-chart-5",
};

const defaultTones: ChartTone[] = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
];

function ChartBarRow({
  item,
  tone,
  pct,
}: {
  item: ChartDatum;
  tone: ChartTone;
  pct: number;
}) {
  const format = useFormatter();

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-2 font-medium text-foreground">
          <span
            className={cn("size-2.5 shrink-0 rounded-full", swatchClassMap[tone])}
            aria-hidden="true"
          />
          <span>{item.label}</span>
        </span>
        <span className="font-semibold tabular-nums text-foreground">
          {format.number(item.value)}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-badge bg-muted">
        <svg
          aria-hidden="true"
          className="block h-full w-full rtl:-scale-x-100"
          preserveAspectRatio="none"
        >
          <rect
            x="0"
            y="0"
            height="100%"
            width={`${pct}%`}
            className={cn(
              "transition-[width] duration-normal ease-out",
              fillClassMap[tone],
            )}
          />
        </svg>
      </div>
    </div>
  );
}

function ChartBody({
  loading,
  children,
  data,
  emptyText,
}: {
  loading: boolean;
  children?: React.ReactNode;
  data?: ChartDatum[];
  emptyText?: string;
}) {
  const t = useTranslations("ui.chart");
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-5/6" />
        <Skeleton className="h-6 w-4/6" />
      </div>
    );
  }
  if (children) return <>{children}</>;
  if (!data || data.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        {emptyText ?? t("empty")}
      </p>
    );
  }
  const maxValue = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-3">
      {data.map((item, idx) => (
        <ChartBarRow
          key={item.id}
          item={item}
          tone={item.tone ?? defaultTones[idx % defaultTones.length]}
          pct={Math.round((item.value / maxValue) * 100)}
        />
      ))}
    </div>
  );
}

export function ChartWrapper({
  title,
  subtitle,
  action,
  data,
  loading = false,
  emptyText,
  children,
  className,
}: ChartWrapperProps) {
  return (
    <Card className={cn("w-full", className)}>
      <figure className="m-0">
        <CardHeader className="flex flex-row items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle>{title}</CardTitle>
            {subtitle ? (
              <figcaption>
                <CardDescription>{subtitle}</CardDescription>
              </figcaption>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </CardHeader>
        <CardContent>
          <ChartBody loading={loading} data={data} emptyText={emptyText}>
            {children}
          </ChartBody>
        </CardContent>
      </figure>
    </Card>
  );
}
