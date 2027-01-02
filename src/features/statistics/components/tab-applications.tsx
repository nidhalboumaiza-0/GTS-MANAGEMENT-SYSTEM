"use client";

import * as React from "react";
import { Briefcase, Building2, CheckCircle2, Clock } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { BarChartCard, KpiCard } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Pagination } from "@/components/ui/pagination";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { buildStatisticsHref } from "../period";
import { STATISTICS_INSTITUTION_KINDS, type ApplicationsStatsData, type StatisticsFilterState, type StatisticsInstitutionKind } from "../types";
import { ChartPngButton } from "./chart-download-action";

const PAGE_SIZE = 5;

function ratePct(accepted: number, decided: number): number {
  return decided > 0 ? Math.round((accepted / decided) * 100) : 0;
}

function InstitutionKindFilterStrip({ filters }: { filters: StatisticsFilterState }) {
  const t = useTranslations("statistics.applications.kindFilter");
  const current: StatisticsInstitutionKind = filters.institutionKind ?? "all";
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-card border border-border bg-muted p-1" role="group" aria-label={t("label")}>
      {STATISTICS_INSTITUTION_KINDS.map((kind) => {
        const active = current === kind;
        return (
          <Link
            key={kind}
            href={buildStatisticsHref({ institutionKind: kind === "all" ? undefined : kind }, filters)}
            aria-current={active ? "true" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-control px-3 py-1 text-xs font-medium transition-colors duration-fast sm:min-h-8",
              active ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {kind === "university" ? <Building2 className="size-3.5" aria-hidden="true" /> : null}
            {kind === "training_center" ? <Briefcase className="size-3.5" aria-hidden="true" /> : null}
            <span>{t(kind)}</span>
          </Link>
        );
      })}
    </div>
  );
}

function ByKindSummaryCards({ byKind }: { byKind: NonNullable<ApplicationsStatsData["by_kind"]> }) {
  const t = useTranslations("statistics.applications");
  const format = useFormatter();
  if (byKind.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {byKind.map((row) => (
        <Card key={row.kind}>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-control bg-primary-subtle text-primary" aria-hidden="true">
                {row.kind === "training_center" ? <Briefcase className="size-4" /> : <Building2 className="size-4" />}
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">{t(`kindFilter.${row.kind}`)}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {t("kindBreakdown", { accepted: format.number(row.accepted_count), refused: format.number(row.refused_count) })}
                </p>
              </div>
            </div>
            <Link
              href={buildStudentsHref({ studyPath: row.kind === "training_center" ? "training_center" : "university" })}
              className="text-xl font-bold tabular-nums text-foreground hover:text-primary hover:underline"
            >
              {format.number(row.total_apps)}
            </Link>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function buildUnivColumns(t: (k: string) => string, format: ReturnType<typeof useFormatter>): DataTableColumn<ApplicationsStatsData["top_universities"][number]>[] {
  return [
    { key: "univ", header: t("applications.columns.university"), cell: (r) => <Link href={`/universities/${r.university_id}`} className="font-medium text-primary hover:underline" dir="auto">{r.university_name}</Link> },
    { key: "country", header: t("applications.columns.country"), cell: (r) => <Link href={buildStudentsHref({ countryCode: r.country_code })} className="hover:underline"><CountryLabel code={r.country_code} name={r.country_code.toUpperCase()} size="sm" /></Link> },
    { key: "total", header: t("applications.columns.total"), numeric: true, cell: (r) => <Link href={buildStudentsHref({ universityId: r.university_id })} className="font-semibold tabular-nums text-foreground hover:text-primary hover:underline">{format.number(r.total_apps)}</Link> },
    { key: "rate", header: t("applications.columns.acceptanceRate"), numeric: true, cell: (r) => <Badge tone="neutral" className="tabular-nums">{format.number(ratePct(r.accepted_count, r.decided_count))}%</Badge> },
  ];
}

function buildCentreColumns(t: (k: string) => string, format: ReturnType<typeof useFormatter>): DataTableColumn<NonNullable<ApplicationsStatsData["top_centres"]>[number]>[] {
  return [
    { key: "centre", header: t("applications.columns.centre"), cell: (r) => <Link href={`/training-centres/${r.centre_id}`} className="font-medium text-primary hover:underline" dir="auto">{r.centre_name}</Link> },
    { key: "country", header: t("applications.columns.country"), cell: (r) => <Link href={buildStudentsHref({ countryCode: r.country_code, studyPath: "training_center" })} className="hover:underline"><CountryLabel code={r.country_code} name={r.country_code.toUpperCase()} size="sm" /></Link> },
    { key: "total", header: t("applications.columns.total"), numeric: true, cell: (r) => <Link href={buildStudentsHref({ universityId: r.centre_id })} className="font-semibold tabular-nums text-foreground hover:text-primary hover:underline">{format.number(r.total_apps)}</Link> },
    { key: "rate", header: t("applications.columns.acceptanceRate"), numeric: true, cell: (r) => <Badge tone="neutral" className="tabular-nums">{format.number(ratePct(r.accepted_count, r.decided_count))}%</Badge> },
  ];
}

function buildMonthlyAppSeries(byMonth: ApplicationsStatsData["by_month"], format: ReturnType<typeof useFormatter>) {
  return byMonth.map((m) => ({
    id: m.month,
    label: format.dateTime(new Date(`${m.month}-01T12:00:00Z`), { month: "short", year: "numeric", timeZone: "UTC" }),
    value: m.accepted,
    secondaryValue: Math.max(0, m.total - m.accepted),
  }));
}

export function StatisticsApplicationsTab({ data, filters }: { data: ApplicationsStatsData; filters: StatisticsFilterState }) {
  const t = useTranslations("statistics");
  const format = useFormatter();
  const [page, setPage] = React.useState(1);
  const countryRef = React.useRef<HTMLElement>(null);
  const monthRef = React.useRef<HTMLElement>(null);
  const domainsRef = React.useRef<HTMLElement>(null);

  const totalPages = Math.max(1, Math.ceil(data.top_universities.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedUnivs = data.top_universities.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const topCentres = data.top_centres ?? [];
  const topDomains = data.top_domains ?? [];
  const overallRate = ratePct(data.summary.accepted_count, data.summary.decided_count);
  const byCountryData = data.by_country.map((c) => ({ id: c.id, label: c.name, value: ratePct(c.accepted_count, c.decided_count), href: buildStudentsHref({ countryCode: c.code, appStatus: "accepted" }) }));

  return (
    <div className="space-y-6">
      <InstitutionKindFilterStrip filters={filters} />
      <ByKindSummaryCards byKind={data.by_kind ?? []} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label={t("applications.totalApps")} value={data.summary.total_applications} formatter={(n) => format.number(n)} icon={<Building2 className="size-4" aria-hidden="true" />} href={buildStudentsHref({})} />
        <KpiCard label={t("applications.acceptanceRate")} formattedValue={`${format.number(overallRate)}%`} icon={<CheckCircle2 className="size-4" aria-hidden="true" />} toneClass="bg-success-bg text-success-fg" href={buildStudentsHref({ appStatus: "accepted" })} />
        <KpiCard label={t("applications.avgDecisionDays")} formattedValue={t("daysValue", { days: format.number(data.summary.avg_decision_days) })} icon={<Clock className="size-4" aria-hidden="true" />} toneClass="bg-info-bg text-info-fg" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarChartCard figureRef={countryRef} title={t("applications.rateByCountry")} data={byCountryData} seriesLabel={t("applications.columns.acceptanceRate")} valueFormatter={(n) => `${format.number(n)}%`} emptyText={t("empty")} action={<ChartPngButton figureRef={countryRef} filename="acceptance-rate-country.png" />} />
        <BarChartCard figureRef={monthRef} title={t("applications.monthlyStacked")} data={buildMonthlyAppSeries(data.by_month, format)} seriesLabel={t("applications.accepted")} stackedSeries={[{ dataKey: "value", label: t("applications.accepted"), colorVar: "var(--color-chart-2)", colorClass: "bg-chart-2" }, { dataKey: "secondaryValue", label: t("applications.otherStatuses"), colorVar: "var(--color-chart-1)", colorClass: "bg-chart-1" }]} emptyText={t("empty")} action={<ChartPngButton figureRef={monthRef} filename="applications-per-month.png" />} />
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">{t("applications.topUniversities")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <DataTable columns={buildUnivColumns(t, format)} rows={pagedUnivs} getRowKey={(r) => r.university_id} emptyTitle={t("empty")} caption={t("applications.topUniversities")} />
          <Pagination page={safePage} totalPages={totalPages} totalItems={data.top_universities.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">{t("applications.topCentres")}</CardTitle></CardHeader>
          <CardContent>
            <DataTable columns={buildCentreColumns(t, format)} rows={topCentres} getRowKey={(r) => r.centre_id} emptyTitle={t("empty")} caption={t("applications.topCentres")} />
          </CardContent>
        </Card>
        <BarChartCard figureRef={domainsRef} title={t("applications.topDomains")} data={topDomains.map((d) => ({ id: d.id, label: d.name, value: d.total_apps, href: `/training-centres?domain=${encodeURIComponent(d.code)}` }))} seriesLabel={t("applications.columns.total")} horizontal emptyText={t("empty")} action={<ChartPngButton figureRef={domainsRef} filename="top-training-domains.png" />} />
      </div>
    </div>
  );
}
