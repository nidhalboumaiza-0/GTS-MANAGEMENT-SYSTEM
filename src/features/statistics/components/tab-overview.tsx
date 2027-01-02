"use client";

import * as React from "react";
import { Briefcase, CheckCircle2, FileCheck2, Stamp, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { AreaChartCard, BarChartCard, DonutChartCard, FunnelChartCard, KpiCard, type KpiCardProps } from "@/components/charts";
import { CountryFlag } from "@/components/ui/country-flag";
import { buildStudentsHref } from "@/features/students";
import { computeFunnelStepRates } from "../period";
import type { OverviewStatsData, StatisticsFilterState } from "../types";
import { ChartPngButton } from "./chart-download-action";

function buildOverviewKpis(
  data: OverviewStatsData,
  filters: StatisticsFilterState,
  baseTab: "all" | "mine",
  t: (k: string) => string,
  fmt: (n: number) => string,
): Array<{ id: string; card: KpiCardProps }> {
  const c = data.kpi.current;
  const p = data.kpi.previous;
  return [
    { id: "reg", card: { label: t("kpi.registered"), value: c.registered, previousValue: p?.registered, formatter: fmt, icon: <Users className="size-4" aria-hidden="true" />, toneClass: "bg-primary-subtle text-primary", href: buildStudentsHref({ tab: baseTab, countryCode: filters.countryCode, levelCode: filters.levelCode, assignedTo: filters.assignedTo }) } },
    { id: "comp", card: { label: t("kpi.completedFiles"), value: c.completed_files, previousValue: p?.completed_files, formatter: fmt, icon: <FileCheck2 className="size-4" aria-hidden="true" />, toneClass: "bg-success-bg text-success-fg", href: buildStudentsHref({ tab: baseTab, status: "completed", countryCode: filters.countryCode, levelCode: filters.levelCode, assignedTo: filters.assignedTo }) } },
    { id: "apps", card: { label: t("kpi.applicationsSent"), value: c.applications_sent, previousValue: p?.applications_sent, formatter: fmt, icon: <Briefcase className="size-4" aria-hidden="true" />, toneClass: "bg-info-bg text-info-fg", href: buildStudentsHref({ tab: baseTab, countryCode: filters.countryCode, levelCode: filters.levelCode, assignedTo: filters.assignedTo }) } },
    { id: "acc", card: { label: t("kpi.acceptances"), value: c.acceptances, previousValue: p?.acceptances, formatter: fmt, icon: <CheckCircle2 className="size-4" aria-hidden="true" />, toneClass: "bg-success-bg text-success-fg", href: buildStudentsHref({ tab: baseTab, appStatus: "accepted", countryCode: filters.countryCode, levelCode: filters.levelCode, assignedTo: filters.assignedTo }) } },
    { id: "visa", card: { label: t("kpi.visaGranted"), value: c.visa_granted, previousValue: p?.visa_granted, formatter: fmt, icon: <Stamp className="size-4" aria-hidden="true" />, toneClass: "bg-warning-bg text-warning-fg", href: buildStudentsHref({ tab: baseTab, hasVisa: "yes", visaStatus: "completed", countryCode: filters.countryCode, levelCode: filters.levelCode, assignedTo: filters.assignedTo }) } },
  ];
}

function buildOverviewFunnel(
  f: OverviewStatsData["funnel"],
  filters: StatisticsFilterState,
  baseTab: "all" | "mine",
  t: (k: string) => string,
) {
  const r = computeFunnelStepRates(f);
  const shared = { tab: baseTab, countryCode: filters.countryCode, levelCode: filters.levelCode, assignedTo: filters.assignedTo };
  return [
    { id: "registered", label: t("funnel.registered"), count: f.registered, conversionPct: r.registeredPct, href: buildStudentsHref(shared) },
    { id: "completed", label: t("funnel.fileComplete"), count: f.file_complete, conversionPct: r.fileCompletePct, href: buildStudentsHref({ ...shared, status: "completed" }) },
    { id: "applied", label: t("funnel.applied"), count: f.applied, conversionPct: r.appliedPct, href: buildStudentsHref({ ...shared, appStatus: "submitted" }) },
    { id: "accepted", label: t("funnel.accepted"), count: f.accepted, conversionPct: r.acceptedPct, href: buildStudentsHref({ ...shared, appStatus: "accepted" }) },
    { id: "visa", label: t("funnel.visaObtained"), count: f.visa_obtained, conversionPct: r.visaObtainedPct, href: buildStudentsHref({ ...shared, hasVisa: "yes", visaStatus: "completed" }) },
  ];
}

function formatBucketLabel(iso: string, granularity: "week" | "month", format: ReturnType<typeof useFormatter>) {
  const d = new Date(`${iso}T12:00:00Z`);
  if (granularity === "month") return format.dateTime(d, { month: "short", year: "numeric", timeZone: "UTC" });
  return format.dateTime(d, { day: "numeric", month: "short", timeZone: "UTC" });
}

export function StatisticsOverviewTab({ data, filters, isAdmin }: { data: OverviewStatsData; filters: StatisticsFilterState; isAdmin: boolean }) {
  const t = useTranslations("statistics");
  const tStu = useTranslations("students");
  const format = useFormatter();
  const baseTab = isAdmin ? "all" : "mine";
  const timeRef = React.useRef<HTMLElement>(null);
  const funnelRef = React.useRef<HTMLElement>(null);
  const countryRef = React.useRef<HTMLElement>(null);
  const levelRef = React.useRef<HTMLElement>(null);
  const pathRef = React.useRef<HTMLElement>(null);
  const fieldRef = React.useRef<HTMLElement>(null);
  const kpis = buildOverviewKpis(data, filters, baseTab, t, (n) => format.number(n));
  const series = data.registrations_series.map((r) => ({ id: r.bucket, label: formatBucketLabel(r.bucket, data.granularity, format), value: r.count, previousValue: r.previous_count ?? undefined }));
  const studyPathData = (data.by_study_path ?? []).map((p) => ({
    id: p.study_path,
    label: tStu(`studyPath.${p.study_path}`),
    value: p.count,
    href: buildStudentsHref({ tab: baseTab, studyPath: p.study_path }),
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((item, idx) => <KpiCard key={item.id} {...item.card} staggerIndex={idx} />)}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AreaChartCard figureRef={timeRef} title={t("overview.registrationsOverTime")} data={series} seriesLabel={t("overview.currentPeriod")} previousLabel={t("overview.previousPeriod")} emptyText={t("empty")} action={<ChartPngButton figureRef={timeRef} filename="registrations-over-time.png" />} />
        <FunnelChartCard figureRef={funnelRef} title={t("overview.funnelTitle")} steps={buildOverviewFunnel(data.funnel, filters, baseTab, t)} emptyText={t("empty")} action={<ChartPngButton figureRef={funnelRef} filename="student-funnel.png" />} />
        <DonutChartCard figureRef={countryRef} title={t("overview.byCountry")} data={data.by_country.map((c) => ({ id: c.id, label: c.name, value: c.count, href: buildStudentsHref({ tab: baseTab, countryCode: c.code }), icon: <CountryFlag code={c.code} size="sm" /> }))} totalLabel={t("kpi.registered")} emptyText={t("empty")} action={<ChartPngButton figureRef={countryRef} filename="students-by-country.png" />} />
        <BarChartCard figureRef={levelRef} title={t("overview.byLevel")} data={data.by_level.map((l) => ({ id: l.id, label: l.name, value: l.count, href: buildStudentsHref({ tab: baseTab, levelCode: l.code }) }))} seriesLabel={t("kpi.registered")} emptyText={t("empty")} action={<ChartPngButton figureRef={levelRef} filename="students-by-level.png" />} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <BarChartCard figureRef={pathRef} title={t("overview.byStudyPath")} data={studyPathData} seriesLabel={t("kpi.registered")} emptyText={t("empty")} action={<ChartPngButton figureRef={pathRef} filename="students-by-study-path.png" />} />
          <p className="px-1 text-xs text-muted-foreground">{t("overview.bothCountedOnceHint")}</p>
        </div>
        <BarChartCard figureRef={fieldRef} title={t("overview.byField")} data={data.by_field.map((f) => ({ id: f.id, label: f.name, value: f.count, href: buildStudentsHref({ tab: baseTab, fieldId: f.id }) }))} seriesLabel={t("kpi.registered")} horizontal emptyText={t("empty")} action={<ChartPngButton figureRef={fieldRef} filename="students-by-field.png" />} />
      </div>
    </div>
  );
}
