"use client";

import * as React from "react";
import { useFormatter } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { CHART_SWATCH_CLASSES } from "./math";

export interface FunnelStep {
  id: string;
  label: string;
  count: number;
  conversionPct: number | null;
  href: string;
}

function FunnelStepRow({ step, idx, max, formatNum }: { step: FunnelStep; idx: number; max: number; formatNum: (n: number) => string }) {
  const widthPct = step.count === 0 ? 0 : Math.min(100, Math.max(6, Math.round((step.count / max) * 100)));
  const toneClass = CHART_SWATCH_CLASSES[idx % CHART_SWATCH_CLASSES.length];
  // Avoid misleading >100% step-to-step badges when a later cohort step exceeds an earlier one (e.g. legacy applications).
  const displayPct = step.conversionPct !== null && step.conversionPct <= 100
    ? step.conversionPct
    : idx > 0 && max > 0
      ? Math.min(100, Math.round((step.count / max) * 100))
      : null;
  return (
    <Link href={step.href} className="block rounded-control p-1.5 transition-colors duration-fast hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-foreground">{step.label}</span>
        <span className="inline-flex items-center gap-2 tabular-nums">
          {displayPct !== null ? <Badge tone="neutral">{formatNum(displayPct)}%</Badge> : null}
          <span className="font-semibold text-foreground">{formatNum(step.count)}</span>
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-badge bg-muted">
        <svg aria-hidden="true" className="block h-full w-full rtl:-scale-x-100" preserveAspectRatio="none">
          <rect x="0" y="0" width={`${widthPct}%`} height="100%" className={cn(toneClass.replace("bg-", "fill-"), "transition-[width] duration-normal ease-out")} />
        </svg>
      </div>
    </Link>
  );
}

export function FunnelChartCard({
  title,
  steps,
  emptyText,
  action,
  figureRef,
}: {
  title: string;
  steps: FunnelStep[];
  emptyText: string;
  action?: React.ReactNode;
  figureRef?: React.RefObject<HTMLElement | null>;
}) {
  const format = useFormatter();
  const max = Math.max(steps[0]?.count ?? 0, 1);

  return (
    <Card>
      <figure ref={figureRef} aria-label={title} className="m-0">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <figcaption><CardTitle className="text-base">{title}</CardTitle></figcaption>
          {action}
        </CardHeader>
        <CardContent>
          {steps.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
          ) : (
            <div className="space-y-3">
              {steps.map((step, idx) => (
                <FunnelStepRow key={step.id} step={step} idx={idx} max={max} formatNum={(n) => format.number(n)} />
              ))}
            </div>
          )}
        </CardContent>
      </figure>
    </Card>
  );
}
