"use client";

import { useTranslations } from "next-intl";
import type { SuperAdminPlatformAnalytics } from "../types";
import { CreateDirectorDialog } from "./create-director-dialog";
import { SuperAdminActivityCard } from "./super-admin-activity-card";
import { SuperAdminAgenciesLeaderboard } from "./super-admin-agencies-leaderboard";
import { SuperAdminFinanceCard } from "./super-admin-finance-card";
import { SuperAdminKpiGrid } from "./super-admin-kpi-grid";
import { SuperAdminOverviewCharts } from "./super-admin-overview-charts";
import { SuperAdminPlatformHealthStrip } from "./super-admin-platform-health-strip";

export function SuperAdminOverviewView({ data }: { data: SuperAdminPlatformAnalytics }) {
  const t = useTranslations("superAdmin");
  const regSpark = data.registrationsTrend.slice(-6).map((p) => p.value);
  const appSpark = data.applicationsTrend.slice(-6).map((p) => p.value);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("overview.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("overview.subtitle")}</p>
        </div>
        <CreateDirectorDialog />
      </div>

      <SuperAdminKpiGrid
        totals={data.totals}
        registrationsSparkline={regSpark}
        applicationsSparkline={appSpark}
      />

      <SuperAdminPlatformHealthStrip
        uploads={data.uploads}
        catalog={data.catalog}
        ai={data.ai}
      />

      <SuperAdminFinanceCard items={data.financeByCurrency} />

      <SuperAdminOverviewCharts data={data} />

      <SuperAdminAgenciesLeaderboard agencies={data.agencies} />

      <SuperAdminActivityCard rows={data.recentActivity} />
    </div>
  );
}
