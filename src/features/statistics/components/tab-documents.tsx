"use client";

import * as React from "react";
import { Clock, Languages } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { BarChartCard, KpiCard } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buildStudentsHref } from "@/features/students";
import type { DocumentsStatsData } from "../types";
import { ChartPngButton } from "./chart-download-action";

function RejectionReasonsCard({ reasons, title, emptyLabel, formatNum }: {
  reasons: DocumentsStatsData["rejection_reasons"];
  title: string;
  emptyLabel: string;
  formatNum: (n: number) => string;
}) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {reasons.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <ul className="divide-y divide-border">
            {reasons.map((row) => (
              <li key={row.reason} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                <span className="text-foreground">{row.reason}</span>
                <Badge tone="danger" className="tabular-nums">{formatNum(row.count)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function StatisticsDocumentsTab({ data, isAdmin }: { data: DocumentsStatsData; isAdmin: boolean }) {
  const t = useTranslations("statistics");
  const format = useFormatter();
  const baseTab = isAdmin ? "all" : "mine";
  const missingRef = React.useRef<HTMLElement>(null);
  const rejectedRef = React.useRef<HTMLElement>(null);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard label={t("documents.avgDaysComplete")} formattedValue={t("daysValue", { days: format.number(data.avg_complete_days) })} icon={<Clock className="size-4" aria-hidden="true" />} toneClass="bg-success-subtle text-success" href={buildStudentsHref({ tab: baseTab, status: "completed" })} />
        <KpiCard label={t("documents.waitingTranslation")} value={data.waiting_translation_count} formatter={(n) => format.number(n)} icon={<Languages className="size-4" aria-hidden="true" />} toneClass="bg-warning-subtle text-warning" href={buildStudentsHref({ tab: baseTab, status: "open" })} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarChartCard figureRef={missingRef} title={t("documents.topMissing")} data={data.top_missing.map((d) => ({ id: d.id, label: d.name, value: d.count, href: buildStudentsHref({ tab: baseTab, missingDocs: true }) }))} seriesLabel={t("documents.countLabel")} horizontal emptyText={t("empty")} action={<ChartPngButton figureRef={missingRef} filename="top-missing-documents.png" />} />
        <BarChartCard figureRef={rejectedRef} title={t("documents.rejectedByType")} data={data.rejected_by_type.map((d) => ({ id: d.id, label: d.name, value: d.count, href: buildStudentsHref({ tab: baseTab, missingDocs: true }) }))} seriesLabel={t("documents.countLabel")} horizontal emptyText={t("empty")} action={<ChartPngButton figureRef={rejectedRef} filename="rejected-documents.png" />} />
      </div>
      <RejectionReasonsCard reasons={data.rejection_reasons} title={t("documents.topReasons")} emptyLabel={t("empty")} formatNum={(n) => format.number(n)} />
    </div>
  );
}
