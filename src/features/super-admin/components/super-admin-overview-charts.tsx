"use client";

import { useTranslations } from "next-intl";
import { AreaChartCard, BarChartCard, DonutChartCard } from "@/components/charts";
import type { SuperAdminCountDatum, SuperAdminPlatformAnalytics } from "../types";

function mapLabels(data: SuperAdminCountDatum[], labelFn: (key: string) => string) {
  return data.map((d) => ({ ...d, label: labelFn(d.id) }));
}

function TrendRow({ data }: { data: SuperAdminPlatformAnalytics }) {
  const t = useTranslations("superAdmin");
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <AreaChartCard title={t("charts.registrationsTrend")} data={data.registrationsTrend} seriesLabel={t("nav.students")} emptyText={t("common.empty")} />
      <AreaChartCard title={t("charts.applicationsTrend")} data={data.applicationsTrend} seriesLabel={t("kpis.applications")} emptyText={t("common.empty")} />
    </div>
  );
}

function AgencyCountryRow({ data }: { data: SuperAdminPlatformAnalytics }) {
  const t = useTranslations("superAdmin");
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <BarChartCard title={t("charts.studentsByAgency")} data={data.studentsByAgency} seriesLabel={t("nav.students")} horizontal emptyText={t("common.empty")} />
      <BarChartCard title={t("charts.topCountries")} data={data.topCountries} seriesLabel={t("nav.students")} horizontal emptyText={t("common.empty")} />
    </div>
  );
}

function StatusDonutRow({ data }: { data: SuperAdminPlatformAnalytics }) {
  const t = useTranslations("superAdmin");
  const studentStatusLabel = (k: string) => t.has(`statuses.student.${k}`) ? t(`statuses.student.${k}`) : k;
  const appStatusLabel = (k: string) => t.has(`statuses.application.${k}`) ? t(`statuses.application.${k}`) : k;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <DonutChartCard title={t("charts.studentsByStatus")} data={mapLabels(data.studentsByStatus, studentStatusLabel)} totalLabel={t("nav.students")} emptyText={t("common.empty")} />
      <DonutChartCard title={t("charts.applicationsByStatus")} data={mapLabels(data.applicationsByStatus, appStatusLabel)} totalLabel={t("kpis.applications")} emptyText={t("common.empty")} />
      <DonutChartCard title={t("charts.studentsByLevel")} data={data.studentsByLevel} totalLabel={t("nav.students")} emptyText={t("common.empty")} />
    </div>
  );
}

function DocsFilesRow({ data }: { data: SuperAdminPlatformAnalytics }) {
  const t = useTranslations("superAdmin");
  const docStatusLabel = (k: string) => t.has(`statuses.document.${k}`) ? t(`statuses.document.${k}`) : k;
  const fileKindLabel = (k: string) => t.has(`statuses.fileKind.${k}`) ? t(`statuses.fileKind.${k}`) : k;
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <BarChartCard title={t("charts.documentsHealth")} data={mapLabels(data.documentsHealth, docStatusLabel)} seriesLabel={t("charts.documentsCount")} horizontal emptyText={t("common.empty")} />
      <BarChartCard title={t("charts.filesByKind")} data={mapLabels(data.filesByKind, fileKindLabel)} seriesLabel={t("charts.filesCount")} emptyText={t("common.empty")} />
    </div>
  );
}

export function SuperAdminOverviewCharts({ data }: { data: SuperAdminPlatformAnalytics }) {
  return (
    <div className="space-y-4">
      <TrendRow data={data} />
      <AgencyCountryRow data={data} />
      <StatusDonutRow data={data} />
      <DocsFilesRow data={data} />
    </div>
  );
}
