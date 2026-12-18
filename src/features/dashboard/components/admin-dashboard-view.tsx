"use client";

import { Download, History } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AdminDashboardData } from "../types";
import { DashboardApplicationsSection } from "./dashboard-applications-section";
import { DashboardAttentionLists } from "./dashboard-attention-lists";
import { DashboardStudentCharts } from "./dashboard-charts";
import { DashboardFinanceSection } from "./dashboard-finance-section";
import { DashboardKpiStrip } from "./dashboard-kpi-strip";

export function AdminDashboardView({ data }: { data: AdminDashboardData }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("adminSubtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/activity">
              <History className="size-4" aria-hidden="true" />
              <span>{t("actions.activityLog")}</span>
            </Link>
          </Button>
          <Button asChild variant="outline">
            <a href={`/api/exports/students?locale=${locale}`} download>
              <Download className="size-4" aria-hidden="true" />
              <span>{t("actions.exportStudentsCsv")}</span>
            </a>
          </Button>
        </div>
      </div>

      <DashboardKpiStrip totals={data.totals} isEmployee={false} />
      <DashboardStudentCharts data={data} />
      <DashboardAttentionLists
        needsAttention={data.needs_attention}
        warningMonths={data.warning_months}
        isEmployee={false}
      />
      <DashboardApplicationsSection data={data} />
      <DashboardFinanceSection
        feesByMonth={data.applications.fees_paid_by_month}
        owedByCurrency={data.applications.owed_by_currency}
      />
    </div>
  );
}
