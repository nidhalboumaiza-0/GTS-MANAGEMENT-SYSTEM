"use client";

import { useFormatter, useTranslations } from "next-intl";
import { ChartWrapper, type ChartTone } from "@/components/ui/chart-wrapper";
import { CountryFlag } from "@/components/ui/country-flag";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { AdminDashboardData } from "../types";

export interface ClickableBarDatum {
  id: string;
  label: React.ReactNode;
  value: number;
  href: string;
}

const TONES: ChartTone[] = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"];

const FILL_CLASSES: Record<ChartTone, string> = {
  "chart-1": "fill-chart-1",
  "chart-2": "fill-chart-2",
  "chart-3": "fill-chart-3",
  "chart-4": "fill-chart-4",
  "chart-5": "fill-chart-5",
};

const SWATCH_CLASSES: Record<ChartTone, string> = {
  "chart-1": "bg-chart-1",
  "chart-2": "bg-chart-2",
  "chart-3": "bg-chart-3",
  "chart-4": "bg-chart-4",
  "chart-5": "bg-chart-5",
};

export function formatYearMonth(monthKey: string, format: ReturnType<typeof useFormatter>): string {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number.parseInt(yStr ?? "", 10);
  const month = Number.parseInt(mStr ?? "", 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return monthKey;
  return format.dateTime(new Date(Date.UTC(year, month - 1, 1)), {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function ClickableChartBars({
  rows,
  emptyText,
  fixedTone,
}: {
  rows: ClickableBarDatum[];
  emptyText: string;
  fixedTone?: ChartTone;
}) {
  const format = useFormatter();
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;
  }
  const maxValue = Math.max(...rows.map((r) => r.value), 1);

  return (
    <div className="space-y-2.5">
      {rows.map((row, idx) => {
        const tone = fixedTone ?? TONES[idx % TONES.length];
        const pct = row.value === 0 ? 0 : Math.max(2, Math.round((row.value / maxValue) * 100));
        return (
          <Link
            key={row.id}
            href={row.href}
            className="block rounded-control p-1 transition-colors duration-fast hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="inline-flex min-w-0 items-center gap-2 font-medium text-foreground">
                <span className={cn("size-2.5 shrink-0 rounded-full", SWATCH_CLASSES[tone])} aria-hidden="true" />
                <span className="truncate">{row.label}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-foreground">
                {format.number(row.value)}
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-badge bg-muted">
              <svg aria-hidden="true" className="block h-full w-full rtl:-scale-x-100" preserveAspectRatio="none">
                <rect x="0" y="0" height="100%" width={`${pct}%`} className={cn("transition-[width] duration-normal ease-out", FILL_CLASSES[tone])} />
              </svg>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function buildStudentChartSeries(data: AdminDashboardData, format: ReturnType<typeof useFormatter>) {
  return {
    countryRows: data.by_country.map((c) => ({
      id: c.id,
      label: (
        <span className="inline-flex items-center gap-2">
          <CountryFlag code={c.code} size="sm" />
          <span>{c.name}</span>
        </span>
      ),
      value: c.count,
      href: buildStudentsHref({ countryCode: c.code }),
    })),
    levelRows: data.by_level.map((l) => ({
      id: l.id,
      label: l.name,
      value: l.count,
      href: buildStudentsHref({ levelCode: l.code }),
    })),
    monthRows: data.by_month.slice(-5).map((m) => {
      const [yStr, mStr] = m.month.split("-");
      const y = Number.parseInt(yStr ?? "", 10);
      const mo = Number.parseInt(mStr ?? "", 10);
      return {
        id: m.month,
        label: formatYearMonth(m.month, format),
        value: m.count,
        href: Number.isInteger(y) && Number.isInteger(mo) ? `/students/registrations?year=${y}&month=${mo}` : "/students/registrations",
      };
    }),
    employeeRows: data.by_employee.map((e) => ({
      id: e.id,
      label: e.full_name,
      value: e.count,
      href: buildStudentsHref({ assignedTo: e.id }),
    })),
  };
}

export function DashboardStudentCharts({ data }: { data: AdminDashboardData }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const series = buildStudentChartSeries(data, format);

  return (
    <section aria-label={t("charts.sectionLabel")} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartWrapper title={t("charts.byCountry")} subtitle={t("charts.clickToFilter")}>
        <ClickableChartBars rows={series.countryRows} emptyText={t("empty.chart")} />
      </ChartWrapper>
      <ChartWrapper title={t("charts.byLevel")} subtitle={t("charts.clickToFilter")}>
        <ClickableChartBars rows={series.levelRows} emptyText={t("empty.chart")} />
      </ChartWrapper>
      <ChartWrapper
        title={t("charts.byMonth")}
        subtitle={t("charts.last5Months")}
        action={
          <Link href="/students/registrations" className="text-xs font-medium text-primary hover:underline">
            {t("charts.seeAll")}
          </Link>
        }
      >
        <ClickableChartBars rows={series.monthRows} emptyText={t("empty.chart")} fixedTone="chart-1" />
      </ChartWrapper>
      <ChartWrapper title={t("charts.byEmployee")} subtitle={t("charts.clickToFilter")}>
        <ClickableChartBars rows={series.employeeRows} emptyText={t("empty.chart")} />
      </ChartWrapper>
    </section>
  );
}
