"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFormatter, useLocale } from "next-intl";
import { ChartCardContainer, ChartTooltipSurface } from "@/components/ui/chart";
import { Link, useRouter } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { CHART_COLOR_VARS, CHART_SWATCH_CLASSES } from "./math";
import { usePrefersReducedMotion } from "./motion";

export interface BarDatum {
  id: string;
  label: string;
  value: number;
  secondaryValue?: number;
  href?: string;
}

export interface StackedSeriesDef {
  dataKey: "value" | "secondaryValue";
  label: string;
  colorVar: string;
  colorClass: string;
}

function BarTooltip({
  active,
  payload,
  series,
  singleLabel,
  formatter,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ dataKey?: string; value?: number; payload?: { label?: string; colorClass?: string } }>;
  series?: StackedSeriesDef[];
  singleLabel: string;
  formatter: (n: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const title = payload[0]?.payload?.label ?? "";
  const items = payload.map((entry) => {
    const def = series?.find((s) => s.dataKey === entry.dataKey);
    return {
      label: def ? def.label : singleLabel,
      value: formatter(Number(entry.value ?? 0)),
      colorClass: def ? def.colorClass : (entry.payload?.colorClass ?? "bg-chart-1"),
    };
  });
  return <ChartTooltipSurface title={title} items={items} />;
}

function BarLinksFooter({ data, formatter }: { data: BarDatum[]; formatter: (n: number) => string }) {
  const links = data.filter((d) => Boolean(d.href));
  if (links.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {links.map((item) => (
        <Link
          key={item.id}
          href={item.href!}
          className="inline-flex items-center gap-1.5 rounded-badge border border-border bg-surface-muted/60 px-2 py-0.5 text-xs text-foreground transition-colors duration-fast hover:border-primary-border hover:text-primary"
        >
          <span className="max-w-36 truncate">{item.label}</span>
          <span className="font-semibold tabular-nums">{formatter(item.value)}</span>
        </Link>
      ))}
    </div>
  );
}

function truncateAxisLabel(value: string, maxLen = 22): string {
  const clean = value.trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function BarPlot(p: {
  data: Array<BarDatum & { fill: string; colorClass: string }>;
  horizontal: boolean;
  stackedSeries?: StackedSeriesDef[];
  singleLabel: string;
  isRtl: boolean;
  reducedMotion: boolean;
  fmt: (n: number) => string;
  onSelect: (href?: string) => void;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={p.data}
        layout={p.horizontal ? "vertical" : "horizontal"}
        margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
        onClick={(state) => {
          const idx = typeof state?.activeTooltipIndex === "number" ? state.activeTooltipIndex : -1;
          if (idx >= 0) p.onSelect(p.data[idx]?.href);
        }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={!p.horizontal} vertical={p.horizontal} />
        {p.horizontal ? (
          <>
            <XAxis type="number" reversed={p.isRtl} allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="label" orientation={p.isRtl ? "right" : "left"} width={168} interval={0} tickFormatter={(v) => truncateAxisLabel(String(v ?? ""), 24)} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
          </>
        ) : (
          <>
            <XAxis dataKey="label" reversed={p.isRtl} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
            <YAxis orientation={p.isRtl ? "right" : "left"} width={36} allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
          </>
        )}
        <Tooltip cursor={{ fill: "var(--color-muted)", fillOpacity: 0.45 }} content={<BarTooltip series={p.stackedSeries} singleLabel={p.singleLabel} formatter={p.fmt} />} />
        {p.stackedSeries ? (
          p.stackedSeries.map((s) => (
            <Bar key={s.dataKey} dataKey={s.dataKey} stackId="a" fill={s.colorVar} radius={4} isAnimationActive={!p.reducedMotion} />
          ))
        ) : (
          <Bar dataKey="value" radius={p.horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} isAnimationActive={!p.reducedMotion}>
            {p.data.map((entry) => <Cell key={entry.id} fill={entry.fill} />)}
          </Bar>
        )}
      </BarChart>
    </ResponsiveContainer>
  );
}

function styleBarData(data: BarDatum[], singleColorVar?: string) {
  return data.map((d, idx) => ({
    ...d,
    fill: singleColorVar ?? CHART_COLOR_VARS[idx % CHART_COLOR_VARS.length],
    colorClass: singleColorVar ? "bg-chart-1" : CHART_SWATCH_CLASSES[idx % CHART_SWATCH_CLASSES.length],
  }));
}

export interface BarChartCardProps {
  title: string;
  data: BarDatum[];
  seriesLabel: string;
  stackedSeries?: StackedSeriesDef[];
  horizontal?: boolean;
  singleColorVar?: string;
  emptyText: string;
  valueFormatter?: (n: number) => string;
  action?: React.ReactNode;
  figureRef?: React.RefObject<HTMLElement | null>;
}

export function BarChartCard(p: BarChartCardProps) {
  const format = useFormatter();
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const reducedMotion = usePrefersReducedMotion();
  const fmt = p.valueFormatter ?? ((n: number) => format.number(n));
  const styled = styleBarData(p.data, p.singleColorVar);

  const chartHeightClass = p.horizontal && styled.length >= 7 ? "h-80" : "h-56";

  return (
    <ChartCardContainer
      title={p.title}
      action={p.action}
      figureRef={p.figureRef}
      hasData={styled.length > 0}
      emptyText={p.emptyText}
      chartHeightClass={chartHeightClass}
      srSummaryRows={styled.map((d) => ({ label: d.label, value: fmt(d.value) }))}
      footer={<BarLinksFooter data={styled} formatter={fmt} />}
    >
      <BarPlot
        data={styled}
        horizontal={Boolean(p.horizontal)}
        stackedSeries={p.stackedSeries}
        singleLabel={p.seriesLabel}
        isRtl={locale === "ar"}
        reducedMotion={reducedMotion}
        fmt={fmt}
        onSelect={(href) => { if (href) router.push(href); }}
      />
    </ChartCardContainer>
  );
}
