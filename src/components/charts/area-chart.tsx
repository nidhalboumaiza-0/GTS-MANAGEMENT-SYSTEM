"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFormatter, useLocale } from "next-intl";
import { ChartCardContainer, ChartTooltipSurface } from "@/components/ui/chart";
import { Link, useRouter } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { usePrefersReducedMotion } from "./motion";

export interface TimeSeriesPoint {
  id: string;
  label: string;
  value: number;
  previousValue?: number;
  href?: string;
}

function AreaTooltipBody({
  active,
  payload,
  seriesLabel,
  previousLabel,
  formatter,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ dataKey?: string; value?: number; payload?: { label?: string } }>;
  seriesLabel: string;
  previousLabel?: string;
  formatter: (n: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const title = payload[0]?.payload?.label ?? "";
  const items = payload.map((entry) => ({
    label: entry.dataKey === "previousValue" ? (previousLabel ?? "Prev") : seriesLabel,
    value: formatter(Number(entry.value ?? 0)),
    colorClass: entry.dataKey === "previousValue" ? "bg-chart-3" : "bg-chart-1",
  }));
  return <ChartTooltipSurface title={title} items={items} />;
}

function ClickableSeriesFooter({ data, formatter }: { data: TimeSeriesPoint[]; formatter: (n: number) => string }) {
  const linkItems = data.filter((d) => Boolean(d.href));
  if (linkItems.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {linkItems.map((pt) => (
        <Link
          key={pt.id}
          href={pt.href!}
          className="inline-flex items-center gap-1.5 rounded-badge border border-border bg-surface-muted/60 px-2 py-0.5 text-xs text-foreground transition-colors duration-fast hover:border-primary-border hover:text-primary"
        >
          <span>{pt.label}</span>
          <span className="font-semibold tabular-nums">{formatter(pt.value)}</span>
        </Link>
      ))}
    </div>
  );
}

function AreaPlot(p: {
  gradId: string;
  data: TimeSeriesPoint[];
  isRtl: boolean;
  reducedMotion: boolean;
  hasComparison: boolean;
  seriesLabel: string;
  previousLabel?: string;
  fmt: (n: number) => string;
  onPointClick: (href?: string) => void;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={p.data}
        margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
        onClick={(state) => {
          const idx = typeof state?.activeTooltipIndex === "number" ? state.activeTooltipIndex : -1;
          if (idx >= 0) p.onPointClick(p.data[idx]?.href);
        }}
      >
        <defs>
          <linearGradient id={p.gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-chart-1)" stopOpacity={0.28} />
            <stop offset="95%" stopColor="var(--color-chart-1)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
        <XAxis dataKey="label" reversed={p.isRtl} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
        <YAxis orientation={p.isRtl ? "right" : "left"} width={36} allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ stroke: "var(--color-border-strong)" }} content={<AreaTooltipBody seriesLabel={p.seriesLabel} previousLabel={p.previousLabel} formatter={p.fmt} />} />
        <Area type="monotone" dataKey="value" stroke="var(--color-chart-1)" strokeWidth={2} fill={`url(#${p.gradId})`} isAnimationActive={!p.reducedMotion} animationDuration={500} />
        {p.hasComparison ? <Line type="monotone" dataKey="previousValue" stroke="var(--color-chart-3)" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={!p.reducedMotion} /> : null}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function AreaChartCard({
  title,
  data,
  seriesLabel,
  previousLabel,
  emptyText,
  valueFormatter,
  action,
  figureRef,
}: {
  title: string;
  data: TimeSeriesPoint[];
  seriesLabel: string;
  previousLabel?: string;
  emptyText: string;
  valueFormatter?: (n: number) => string;
  action?: React.ReactNode;
  figureRef?: React.RefObject<HTMLElement | null>;
}) {
  const gradId = React.useId();
  const format = useFormatter();
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const reducedMotion = usePrefersReducedMotion();
  const fmt = valueFormatter ?? ((n: number) => format.number(n));

  return (
    <ChartCardContainer
      title={title}
      action={action}
      figureRef={figureRef}
      hasData={data.length > 0}
      emptyText={emptyText}
      srSummaryRows={data.map((d) => ({ label: d.label, value: fmt(d.value) }))}
      footer={<ClickableSeriesFooter data={data} formatter={fmt} />}
    >
      <AreaPlot
        gradId={gradId}
        data={data}
        isRtl={locale === "ar"}
        reducedMotion={reducedMotion}
        hasComparison={data.some((d) => d.previousValue !== undefined)}
        seriesLabel={seriesLabel}
        previousLabel={previousLabel}
        fmt={fmt}
        onPointClick={(href) => { if (href) router.push(href); }}
      />
    </ChartCardContainer>
  );
}
