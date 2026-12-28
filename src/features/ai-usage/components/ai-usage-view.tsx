"use client";

import * as React from "react";
import { Activity, ChevronLeft, ChevronRight, Cpu, DollarSign, PlayCircle, ShieldAlert, Sparkles } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { AreaChartCard, KpiCard } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Link } from "@/i18n/navigation";
import type { AdminAiUsageData } from "../types";
import { ResumeBudgetDialog } from "./ai-budget-banner";
import { BreakdownFeatureModelTables, BreakdownUserTable } from "./ai-usage-tables";

function shiftIsoMonth(month: string, delta: -1 | 1): string {
  const [yStr, mStr] = month.split("-");
  const dt = new Date(Date.UTC(Number.parseInt(yStr, 10), Number.parseInt(mStr, 10) - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

function AiUsageHeaderBar({ data, onResume }: { data: AdminAiUsageData; onResume: () => void }) {
  const t = useTranslations("aiUsage");
  const tAi = useTranslations("ai.status");
  const format = useFormatter();
  const [y, m] = data.month.split("-").map((v) => Number.parseInt(v, 10));
  const headingDate = format.dateTime(new Date(Date.UTC(y, m - 1, 1)), { month: "long", year: "numeric", timeZone: "UTC" });
  const prevMonth = shiftIsoMonth(data.month, -1);
  const nextMonth = shiftIsoMonth(data.month, 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={data.configured ? "success" : "warning"}>{data.configured ? tAi("configured") : tAi("notConfigured")}</Badge>
        {data.models.fast ? <Badge tone="neutral"><span className="text-muted-foreground">{t("modelLabels.fast")}:</span> <span dir="ltr">{data.models.fast}</span></Badge> : null}
        {data.models.strong ? <Badge tone="neutral"><span className="text-muted-foreground">{t("modelLabels.strong")}:</span> <span dir="ltr">{data.models.strong}</span></Badge> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon" aria-label={t("prevMonth")}>
          <Link href={`/config/ai-usage?month=${prevMonth}`}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" /></Link>
        </Button>
        <Badge tone="neutral" className="px-3 py-1.5 capitalize">{headingDate}</Badge>
        <Button asChild variant="outline" size="icon" aria-label={t("nextMonth")}>
          <Link href={`/config/ai-usage?month=${nextMonth}`}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" /></Link>
        </Button>
        {data.isPaused100 ? (
          <Button type="button" size="sm" onClick={onResume}>
            <PlayCircle className="size-4" aria-hidden="true" />
            <span>{t("resume.button")}</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function AiBudgetStatusCard({ data, fmtUsd }: { data: AdminAiUsageData; fmtUsd: (n: number) => string }) {
  const t = useTranslations("aiUsage");
  const tone = data.isPaused100 ? "danger" : data.isWarning80 ? "warning" : "success";
  const statusLabel = data.isPaused100 ? t("budgetStates.paused") : data.isWarning80 ? t("budgetStates.warning") : t("budgetStates.ok");

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">{t("budgetCardTitle")}</p>
            <p className="text-xs text-muted-foreground tabular-nums" dir="ltr">
              {fmtUsd(data.totals.costUsd)} / {fmtUsd(data.budgetUsd)} ({Math.round(data.percentUsed)}%)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={tone}>{statusLabel}</Badge>
            <Button asChild size="sm" variant="outline"><Link href="/config/settings">{t("editBudgetLink")}</Link></Button>
          </div>
        </div>
        <ProgressBar value={Math.min(Math.round(data.percentUsed), 100)} max={100} showValue={false} tone={data.isWarning80 ? "warning" : "primary"} />
      </CardContent>
    </Card>
  );
}

export function AiUsageView({ data }: { data: AdminAiUsageData }) {
  const t = useTranslations("aiUsage");
  const format = useFormatter();
  const [resumeOpen, setResumeOpen] = React.useState(false);
  const fmtNum = (n: number) => format.number(n);
  const fmtUsd = (n: number) => format.number(n, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const dailySeries = data.byDay.map((d) => ({
    id: d.day,
    label: d.day.slice(8),
    value: d.costUsd,
  }));

  return (
    <div className="space-y-6">
      <AiUsageHeaderBar data={data} onResume={() => setResumeOpen(true)} />
      <AiBudgetStatusCard data={data} fmtUsd={fmtUsd} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label={t("kpi.costMonth")} formattedValue={fmtUsd(data.totals.costUsd)} icon={<DollarSign className="size-4" aria-hidden="true" />} />
        <KpiCard label={t("kpi.totalCalls")} value={data.totals.callsCount} formatter={fmtNum} icon={<Activity className="size-4" aria-hidden="true" />} staggerIndex={1} />
        <KpiCard label={t("kpi.cachedTokens")} value={data.totals.cachedTokens} formatter={fmtNum} icon={<Sparkles className="size-4" aria-hidden="true" />} staggerIndex={2} />
        <KpiCard label={t("kpi.offTopic")} value={data.totals.offTopicCount} formatter={fmtNum} icon={<ShieldAlert className="size-4" aria-hidden="true" />} staggerIndex={3} />
      </div>

      {data.totals.callsCount === 0 ? (
        <EmptyState icon={<Cpu className="size-5" aria-hidden="true" />} title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <>
          <AreaChartCard title={t("dailyChartTitle")} data={dailySeries} seriesLabel={t("columns.cost")} emptyText={t("empty.title")} valueFormatter={fmtUsd} />
          <BreakdownFeatureModelTables byFeature={data.byFeature} byModel={data.byModel} />
          <BreakdownUserTable byUser={data.byUser} />
        </>
      )}

      <ResumeBudgetDialog open={resumeOpen} onOpenChange={setResumeOpen} spentUsd={data.totals.costUsd} budgetUsd={data.budgetUsd} />
    </div>
  );
}
