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

export function ChartWrapper({
  title,
  subtitle,
  data,
  loading = false,
  emptyText,
  children,
  className,
}: ChartWrapperProps) {
  const t = useTranslations("ui.chart");
  const format = useFormatter();

  const maxValue = React.useMemo(() => {
    if (!data || data.length === 0) return 0;
    return Math.max(...data.map((d) => d.value), 1);
  }, [data]);

  return (
    <Card className={cn("w-full", className)}>
      <figure className="m-0">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {subtitle ? (
            <figcaption>
              <CardDescription>{subtitle}</CardDescription>
            </figcaption>
          ) : null}
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3" aria-busy="true">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-5/6" />
              <Skeleton className="h-6 w-4/6" />
            </div>
          ) : children ? (
            children
          ) : !data || data.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {emptyText ?? t("empty")}
            </p>
          ) : (
            <div className="space-y-3">
              {data.map((item, idx) => {
                const tone = item.tone ?? defaultTones[idx % defaultTones.length];
                const pct = Math.round((item.value / maxValue) * 100);
                return (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="inline-flex items-center gap-2 font-medium text-foreground">
                        <span
                          className={cn(
                            "size-2.5 shrink-0 rounded-full",
                            swatchClassMap[tone],
                          )}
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
              })}
            </div>
          )}
        </CardContent>
      </figure>
    </Card>
  );
}
