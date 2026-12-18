"use client";

import * as React from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useFormatter } from "next-intl";
import { ChartCardContainer, ChartTooltipSurface } from "@/components/ui/chart";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { CHART_COLOR_VARS, CHART_SWATCH_CLASSES } from "./math";
import { CountUpNumber, usePrefersReducedMotion } from "./motion";

export interface DonutDatum {
  id: string;
  label: string;
  value: number;
  href?: string;
  icon?: React.ReactNode;
}

type StyledDonutDatum = DonutDatum & { fill: string; colorClass: string };

function DonutTooltipContent({
  active,
  payload,
  formatter,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ name?: string; value?: number; payload?: { colorClass?: string } }>;
  formatter: (n: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  return (
    <ChartTooltipSurface
      items={[{ label: String(item.name ?? ""), value: formatter(Number(item.value ?? 0)), colorClass: item.payload?.colorClass }]}
    />
  );
}

function DonutLegend({ data, formatNum }: { data: StyledDonutDatum[]; formatNum: (n: number) => string }) {
  return (
    <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
      {data.map((item) => {
        const row = (
          <span className="flex w-full items-center justify-between gap-2 text-xs">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground">
              <span className={cn("size-2 shrink-0 rounded-full", item.colorClass)} aria-hidden="true" />
              {item.icon}
              <span className="truncate">{item.label}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-foreground">{formatNum(item.value)}</span>
          </span>
        );
        return (
          <li key={item.id}>
            {item.href ? (
              <Link href={item.href} className="block rounded-control px-2 py-1 transition-colors duration-fast hover:bg-muted/70">{row}</Link>
            ) : (
              <div className="px-2 py-1">{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function DonutPlot({
  chartData,
  total,
  totalLabel,
  reducedMotion,
  formatNum,
  onSelect,
}: {
  chartData: StyledDonutDatum[];
  total: number;
  totalLabel: string;
  reducedMotion: boolean;
  formatNum: (n: number) => string;
  onSelect: (href?: string) => void;
}) {
  return (
    <div className="relative h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="label"
            cx="50%"
            cy="50%"
            innerRadius={56}
            outerRadius={84}
            paddingAngle={2}
            isAnimationActive={!reducedMotion}
            animationDuration={500}
            onClick={(_d, idx) => onSelect(chartData[idx]?.href)}
          >
            {chartData.map((entry) => (
              <Cell key={entry.id} fill={entry.fill} stroke="var(--color-surface)" strokeWidth={2} />
            ))}
          </Pie>
          <Tooltip content={<DonutTooltipContent formatter={formatNum} />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-semibold tabular-nums text-foreground"><CountUpNumber value={total} formatter={formatNum} /></span>
        <span className="text-xs text-muted-foreground">{totalLabel}</span>
      </div>
    </div>
  );
}

export function DonutChartCard({
  title,
  data,
  totalLabel,
  emptyText,
  action,
  figureRef,
}: {
  title: string;
  data: DonutDatum[];
  totalLabel: string;
  emptyText: string;
  action?: React.ReactNode;
  figureRef?: React.RefObject<HTMLElement | null>;
}) {
  const format = useFormatter();
  const router = useRouter();
  const reducedMotion = usePrefersReducedMotion();
  const chartData = data
    .filter((d) => d.value > 0)
    .map((d, idx) => ({
      ...d,
      fill: CHART_COLOR_VARS[idx % CHART_COLOR_VARS.length],
      colorClass: CHART_SWATCH_CLASSES[idx % CHART_SWATCH_CLASSES.length],
    }));
  const total = chartData.reduce((sum, d) => sum + d.value, 0);

  return (
    <ChartCardContainer
      title={title}
      action={action}
      figureRef={figureRef}
      hasData={chartData.length > 0}
      emptyText={emptyText}
      srSummaryRows={chartData.map((d) => ({ label: d.label, value: format.number(d.value) }))}
      footer={<DonutLegend data={chartData} formatNum={(n) => format.number(n)} />}
    >
      <DonutPlot
        chartData={chartData}
        total={total}
        totalLabel={totalLabel}
        reducedMotion={reducedMotion}
        formatNum={(n) => format.number(n)}
        onSelect={(href) => { if (href) router.push(href); }}
      />
    </ChartCardContainer>
  );
}
