"use client";

import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { computeTrendPercent, getStaggerClass } from "./math";
import { CountUpNumber } from "./motion";
import { Sparkline } from "./sparkline";

function TrendBadge({ current, previous, newLabel }: { current: number; previous?: number; newLabel: string }) {
  if (previous === undefined) return null;
  const trend = computeTrendPercent(current, previous);
  const tone = trend.direction === "up" ? "success" : trend.direction === "down" ? "warning" : "neutral";
  const label = trend.percent === null ? newLabel : `${trend.percent > 0 ? "+" : ""}${trend.percent}%`;
  const Icon = trend.direction === "up" ? ArrowUpRight : trend.direction === "down" ? ArrowDownRight : Minus;
  return (
    <Badge tone={tone} className="px-1.5 py-0.5 text-xs tabular-nums">
      <Icon className="size-3" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
  );
}

export interface KpiCardProps {
  label: string;
  value?: number;
  formattedValue?: string;
  previousValue?: number;
  numericCount?: number;
  formatter?: (n: number) => string;
  sparkline?: number[];
  icon: React.ReactNode;
  toneClass?: string;
  href?: string;
  extraLine?: string | null;
  newTrendLabel?: string;
  staggerIndex?: number;
}

function KpiCardBody(p: KpiCardProps & { countVal: number }) {
  return (
    <Card className={cn("h-full transition-colors duration-fast", p.href ? "group-hover:border-primary-border" : "", getStaggerClass(p.staggerIndex ?? 0))}>
      <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{p.label}</span>
          <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-control", p.toneClass ?? "bg-primary-subtle text-primary")}>{p.icon}</span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="truncate text-2xl font-semibold tabular-nums text-foreground" dir={p.formattedValue ? "ltr" : undefined}>
              {p.formattedValue ?? (p.formatter ? <CountUpNumber value={p.countVal} formatter={p.formatter} /> : p.countVal)}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <TrendBadge current={p.countVal} previous={p.previousValue} newLabel={p.newTrendLabel ?? "+100%"} />
              {p.extraLine ? <span className="text-xs font-medium text-muted-foreground tabular-nums" dir="ltr">{p.extraLine}</span> : null}
            </div>
          </div>
          {p.sparkline && p.sparkline.length > 0 ? <Sparkline values={p.sparkline} ariaLabel={p.label} /> : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function KpiCard(p: KpiCardProps) {
  const countVal = p.value ?? p.numericCount ?? 0;
  const body = <KpiCardBody {...p} countVal={countVal} />;
  if (!p.href) return body;
  return (
    <Link href={p.href} className="group block h-full rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {body}
    </Link>
  );
}
