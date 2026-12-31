"use client";

import { useTranslations } from "next-intl";
import { AreaChartCard, BarChartCard, DonutChartCard } from "@/components/charts";
import type { SuperAdminAgencyDetailData, SuperAdminCountDatum } from "../types";

function mapLabels(items: SuperAdminCountDatum[], fn: (key: string) => string) {
  return items.map((item) => ({ ...item, label: fn(item.id) }));
}

export function SuperAdminAgencyDetailCharts({ detail }: { detail: SuperAdminAgencyDetailData }) {
  const t = useTranslations("superAdmin");
  const studentStatusLabel = (key: string) => t.has(`statuses.student.${key}`) ? t(`statuses.student.${key}`) : key;
  const appStatusLabel = (key: string) => t.has(`statuses.application.${key}`) ? t(`statuses.application.${key}`) : key;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AreaChartCard
          title={t("charts.registrationsTrend")}
          data={detail.registrationsTrend}
          seriesLabel={t("nav.students")}
          emptyText={t("common.empty")}
        />
        <BarChartCard
          title={t("charts.topCountries")}
          data={detail.topCountries}
          seriesLabel={t("nav.students")}
          horizontal
          emptyText={t("common.empty")}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <DonutChartCard
          title={t("charts.studentsByStatus")}
          data={mapLabels(detail.studentsByStatus, studentStatusLabel)}
          totalLabel={t("nav.students")}
          emptyText={t("common.empty")}
        />
        <DonutChartCard
          title={t("charts.applicationsByStatus")}
          data={mapLabels(detail.applicationsByStatus, appStatusLabel)}
          totalLabel={t("kpis.applications")}
          emptyText={t("common.empty")}
        />
      </div>
    </div>
  );
}
