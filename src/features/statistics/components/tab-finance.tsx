"use client";

import * as React from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { BarChartCard } from "@/components/charts";
import { StudentAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryFlag } from "@/components/ui/country-flag";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Pagination } from "@/components/ui/pagination";
import { formatCurrencyAmount, getCurrencyDecimals } from "@/features/applications";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { FinanceStatsData } from "../types";
import { ChartPngButton } from "./chart-download-action";

const PAGE_SIZE = 5;

function toMajorNumber(minor: number, currency: string): number {
  const factor = Math.pow(10, getCurrencyDecimals(currency));
  return Number((minor / factor).toFixed(getCurrencyDecimals(currency)));
}

function buildAgeingChartData(ageing: FinanceStatsData["ageing_by_currency"][number] | undefined, currency: string, t: (k: string) => string) {
  if (!ageing) return [];
  return [
    { id: "0_30", label: t("age0_30"), value: toMajorNumber(ageing.bucket_0_30, currency), href: buildStudentsHref({ owedOnly: true }) },
    { id: "31_60", label: t("age31_60"), value: toMajorNumber(ageing.bucket_31_60, currency), href: buildStudentsHref({ owedOnly: true, owedDays: 31 }) },
    { id: "61_90", label: t("age61_90"), value: toMajorNumber(ageing.bucket_61_90, currency), href: buildStudentsHref({ owedOnly: true, owedDays: 61 }) },
    { id: "90_plus", label: t("age90Plus"), value: toMajorNumber(ageing.bucket_90_plus, currency), href: buildStudentsHref({ owedOnly: true, owedDays: 91 }) },
  ];
}

function CurrencyChartsRow({
  currency,
  monthly,
  ageing,
  locale,
}: {
  currency: string;
  monthly: FinanceStatsData["monthly_by_currency"];
  ageing: FinanceStatsData["ageing_by_currency"][number] | undefined;
  locale: AppLocale;
}) {
  const t = useTranslations("statistics.finance");
  const format = useFormatter();
  const monthlyRef = React.useRef<HTMLElement>(null);
  const ageingRef = React.useRef<HTMLElement>(null);
  const decimals = getCurrencyDecimals(currency);
  const fmtMajor = (n: number) => `${format.number(n, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${currency}`;
  const monthlyData = monthly.map((m) => ({ id: `${currency}-${m.month}`, label: format.dateTime(new Date(`${m.month}-01T12:00:00Z`), { month: "short", year: "numeric", timeZone: "UTC" }), value: toMajorNumber(m.paid_minor, currency), secondaryValue: toMajorNumber(m.received_minor, currency) }));
  const totalOwed = ageing ? ageing.bucket_0_30 + ageing.bucket_31_60 + ageing.bucket_61_90 + ageing.bucket_90_plus : 0;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <BarChartCard figureRef={monthlyRef} title={`${t("paidVsReceived")} (${currency})`} data={monthlyData} seriesLabel={t("paidByAgency")} stackedSeries={[{ dataKey: "value", label: t("paidByAgency"), colorVar: "var(--color-chart-1)", colorClass: "bg-chart-1" }, { dataKey: "secondaryValue", label: t("receivedFromStudents"), colorVar: "var(--color-chart-2)", colorClass: "bg-chart-2" }]} valueFormatter={fmtMajor} emptyText={t("noCurrencyData", { currency })} action={<ChartPngButton figureRef={monthlyRef} filename={`finance-monthly-${currency}.png`} />} />
      <BarChartCard figureRef={ageingRef} title={`${t("owedByAge")} (${currency}) · ${formatCurrencyAmount(totalOwed, currency, locale)}`} data={buildAgeingChartData(ageing, currency, t)} seriesLabel={t("owedLabel")} valueFormatter={fmtMajor} emptyText={t("noOwedCurrency", { currency })} action={<ChartPngButton figureRef={ageingRef} filename={`finance-ageing-${currency}.png`} />} />
    </div>
  );
}

function buildTopOwingColumns(
  t: (k: string, v?: Record<string, string | number>) => string,
  locale: AppLocale,
  format: ReturnType<typeof useFormatter>,
): DataTableColumn<FinanceStatsData["top_owing"][number]>[] {
  return [
    {
      key: "student",
      header: t("finance.columns.student"),
      cell: (r) => (
        <Link href={`/students/${r.student_id}?tab=applications`} className="inline-flex items-center gap-2.5 font-medium text-foreground hover:text-primary hover:underline">
          <StudentAvatar name={r.full_name} photoUrl={r.photo_url} seed={r.student_id} size="md" />
          <CountryFlag code={r.country_code} size="sm" />
          <span>{r.full_name}</span>
        </Link>
      ),
    },
    { key: "owed", header: t("finance.columns.owed"), numeric: true, cell: (r) => <span className="font-semibold tabular-nums text-danger" dir="ltr">{formatCurrencyAmount(r.owed_minor, r.currency, locale)}</span> },
    { key: "age", header: t("finance.columns.days"), numeric: true, cell: (r) => <Badge tone={r.days_oldest > 30 ? "warning" : "neutral"} className="tabular-nums">{t("daysValue", { days: format.number(r.days_oldest) })}</Badge> },
  ];
}

export function StatisticsFinanceTab({ data }: { data: FinanceStatsData }) {
  const t = useTranslations("statistics");
  const format = useFormatter();
  const locale = useLocale() as AppLocale;
  const [page, setPage] = React.useState(1);

  const currencies = Array.from(new Set([...data.monthly_by_currency.map((m) => m.currency), ...data.ageing_by_currency.map((a) => a.currency)])).sort();
  const totalPages = Math.max(1, Math.ceil(data.top_owing.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = data.top_owing.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {currencies.length === 0 ? (
        <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">{t("empty")}</CardContent></Card>
      ) : (
        currencies.map((cur) => (
          <CurrencyChartsRow
            key={cur}
            currency={cur}
            monthly={data.monthly_by_currency.filter((m) => m.currency === cur)}
            ageing={data.ageing_by_currency.find((a) => a.currency === cur)}
            locale={locale}
          />
        ))
      )}
      <Card>
        <CardHeader><CardTitle className="text-base">{t("finance.topOwingTitle")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <DataTable columns={buildTopOwingColumns(t, locale, format)} rows={pagedRows} getRowKey={(r) => `${r.student_id}-${r.currency}`} emptyTitle={t("finance.noOwedStudents")} caption={t("finance.topOwingTitle")} />
          <Pagination page={safePage} totalPages={totalPages} totalItems={data.top_owing.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </CardContent>
      </Card>
    </div>
  );
}
