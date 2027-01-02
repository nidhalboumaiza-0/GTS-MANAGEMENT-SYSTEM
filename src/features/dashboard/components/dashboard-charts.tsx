"use client";

import { useFormatter, useTranslations } from "next-intl";
import { AreaChartCard, BarChartCard, DonutChartCard } from "@/components/charts";
import { CountryFlag } from "@/components/ui/country-flag";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import type { AdminDashboardData, DashboardMonthCount, DashboardTotals } from "../types";

export function formatYearMonth(monthKey: string, format: ReturnType<typeof useFormatter>): string {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number.parseInt(yStr ?? "", 10);
  const month = Number.parseInt(mStr ?? "", 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return monthKey;
  return format.dateTime(new Date(Date.UTC(year, month - 1, 1)), { month: "short", year: "numeric", timeZone: "UTC" });
}

function buildRegistrationsSeries(months: DashboardMonthCount[], format: ReturnType<typeof useFormatter>) {
  return months.slice(-5).map((m) => {
    const [yStr, mStr] = m.month.split("-");
    const y = Number.parseInt(yStr ?? "", 10);
    const mo = Number.parseInt(mStr ?? "", 10);
    return {
      id: m.month,
      label: formatYearMonth(m.month, format),
      value: m.count,
      href: Number.isInteger(y) && Number.isInteger(mo) ? `/students/registrations?year=${y}&month=${mo}` : "/students/registrations",
    };
  });
}

function buildFileStatusSeries(totals: DashboardTotals, tab: "all" | "mine", tStu: (k: string) => string) {
  return [
    { id: "open", label: tStu("filters.fileStatusValues.open"), value: totals.open, href: buildStudentsHref({ tab, status: "open" }) },
    { id: "completed", label: tStu("filters.fileStatusValues.completed"), value: totals.completed, href: buildStudentsHref({ tab, status: "completed" }) },
    { id: "archived", label: tStu("filters.fileStatusValues.archived"), value: totals.archived, href: buildStudentsHref({ tab, status: "archived" }) },
  ];
}

function buildAdminChartData(data: AdminDashboardData, format: ReturnType<typeof useFormatter>, tStu: (k: string) => string) {
  return {
    countryItems: data.by_country.map((c) => ({
      id: c.id, label: c.name, value: c.count, href: buildStudentsHref({ countryCode: c.code }), icon: <CountryFlag code={c.code} size="sm" />,
    })),
    regSeries: buildRegistrationsSeries(data.recent_months ?? data.by_month, format),
    fileStatusSeries: buildFileStatusSeries(data.totals, "all", tStu),
    appStatusSeries: data.applications.by_status.map((row) => ({
      id: row.status, label: tStu(`filters.appStatusValues.${row.status}`), value: row.applications_count, href: buildStudentsHref({ appStatus: row.status }),
    })),
    studyPathSeries: (data.by_study_path ?? []).map((row) => ({
      id: row.study_path, label: tStu(`studyPath.${row.study_path}`), value: row.count, href: buildStudentsHref({ studyPath: row.study_path }),
    })),
    topCentresSeries: (data.applications.by_training_centre ?? []).slice(0, 6).map((c) => ({
      id: c.centre_id, label: c.centre_name, value: c.applications_count, href: `/training-centres/${c.centre_id}`,
    })),
  };
}

export function DashboardVisualCharts({ data }: { data: AdminDashboardData }) {
  const t = useTranslations("dashboard");
  const tStu = useTranslations("students");
  const format = useFormatter();
  const s = buildAdminChartData(data, format, tStu);

  return (
    <section aria-label={t("charts.sectionLabel")} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <DonutChartCard title={t("charts.byCountry")} data={s.countryItems} totalLabel={t("kpi.total")} emptyText={t("empty.chart")} />
      <AreaChartCard
        title={t("charts.byMonth")}
        data={s.regSeries}
        seriesLabel={t("kpi.total")}
        emptyText={t("empty.chart")}
        action={<Link href="/students/registrations" className="text-xs font-medium text-primary hover:underline">{t("charts.seeAll")}</Link>}
      />
      <BarChartCard title={t("charts.filesByStatus")} data={s.fileStatusSeries} seriesLabel={t("kpi.total")} emptyText={t("empty.chart")} />
      <BarChartCard title={t("applications.byStatus")} data={s.appStatusSeries} seriesLabel={t("charts.applicationsLabel")} horizontal emptyText={t("empty.chart")} />
      <div className="space-y-1.5">
        <BarChartCard title={t("charts.byStudyPath")} data={s.studyPathSeries} seriesLabel={t("kpi.total")} emptyText={t("empty.chart")} />
        <p className="px-1 text-xs text-muted-foreground">{t("charts.bothCountedOnceHint")}</p>
      </div>
      <BarChartCard
        title={t("charts.topTrainingCentres")}
        data={s.topCentresSeries}
        seriesLabel={t("charts.applicationsLabel")}
        horizontal
        emptyText={t("empty.chart")}
        action={<Link href="/training-centres" className="text-xs font-medium text-primary hover:underline">{t("charts.seeAll")}</Link>}
      />
    </section>
  );
}

export function EmployeeVisualCharts({ totals, months }: { totals: DashboardTotals; months: DashboardMonthCount[] }) {
  const t = useTranslations("dashboard");
  const tStu = useTranslations("students");
  const format = useFormatter();

  return (
    <section aria-label={t("charts.sectionLabel")} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <AreaChartCard
        title={t("charts.byMonth")}
        data={buildRegistrationsSeries(months, format)}
        seriesLabel={t("kpi.total")}
        emptyText={t("empty.chart")}
        action={<Link href="/students/registrations" className="text-xs font-medium text-primary hover:underline">{t("charts.seeAll")}</Link>}
      />
      <BarChartCard title={t("charts.filesByStatus")} data={buildFileStatusSeries(totals, "mine", tStu)} seriesLabel={t("kpi.total")} emptyText={t("empty.chart")} />
    </section>
  );
}
