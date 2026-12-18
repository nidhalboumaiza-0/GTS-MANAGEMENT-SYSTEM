"use client";

import * as React from "react";
import { useFormatter } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { computeHeatmapBucket, HEATMAP_BUCKET_CLASSES } from "./math";

export interface HeatmapCell {
  dayIndex: number; // 0 (Mon) .. 6 (Sun)
  hour: number;     // 0 .. 23
  count: number;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);

function HeatmapMatrix({
  title,
  dayLabels,
  byKey,
  max,
  formatNum,
}: {
  title: string;
  dayLabels: string[];
  byKey: Map<string, number>;
  max: number;
  formatNum: (n: number) => string;
}) {
  return (
    <div className="overflow-x-auto pb-1">
      <div className="min-w-lg space-y-1.5" role="grid" aria-label={title}>
        <div className="gts-heatmap-grid text-xs text-muted-foreground tabular-nums" dir="ltr">
          <span />
          {HOURS.map((h) => <span key={h} className="text-center">{h % 3 === 0 ? String(h) : ""}</span>)}
        </div>
        {dayLabels.map((dayName, dayIdx) => (
          <div key={dayName} className="gts-heatmap-grid" role="row">
            <span className="truncate text-xs font-medium text-muted-foreground">{dayName}</span>
            {HOURS.map((hour) => {
              const count = byKey.get(`${dayIdx}-${hour}`) ?? 0;
              return (
                <div
                  key={hour}
                  role="gridcell"
                  title={`${dayName} ${String(hour).padStart(2, "0")}:00 — ${formatNum(count)}`}
                  aria-label={`${dayName} ${String(hour).padStart(2, "0")}:00: ${formatNum(count)}`}
                  className={cn("h-4 rounded-sm transition-colors", HEATMAP_BUCKET_CLASSES[computeHeatmapBucket(count, max)])}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function HeatmapChartCard({
  title,
  dayLabels,
  cells,
  emptyText,
  action,
  figureRef,
}: {
  title: string;
  dayLabels: string[];
  cells: HeatmapCell[];
  emptyText: string;
  action?: React.ReactNode;
  figureRef?: React.RefObject<HTMLElement | null>;
}) {
  const format = useFormatter();
  const max = Math.max(...cells.map((c) => c.count), 0);
  const byKey = new Map(cells.map((c) => [`${c.dayIndex}-${c.hour}`, c.count]));

  return (
    <Card>
      <figure ref={figureRef} aria-label={title} className="m-0">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <figcaption><CardTitle className="text-base">{title}</CardTitle></figcaption>
          {action}
        </CardHeader>
        <CardContent>
          {max === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
          ) : (
            <HeatmapMatrix title={title} dayLabels={dayLabels} byKey={byKey} max={max} formatNum={(n) => format.number(n)} />
          )}
        </CardContent>
      </figure>
    </Card>
  );
}
