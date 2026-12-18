"use client";

import { BarChart3, Download, History } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AdminDashboardData } from "../types";
import { DashboardAttentionCard } from "./dashboard-attention-card";
import { DashboardVisualCharts } from "./dashboard-charts";
import { DashboardFinanceSection } from "./dashboard-finance-section";
import { DashboardKpiStrip } from "./dashboard-kpi-strip";

export function AdminDashboardView({ data }: { data: AdminDashboardData }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const owed = data.kpi?.owed_by_currency ?? data.applications.owed_by_currency.map((c) => ({ ...c, prev_owed_minor: c.total_owed_minor }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/statistics">
              <BarChart3 className="size-4" aria-hidden="true" />
              <span>{t("actions.seeStatistics")}</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/activity">
              <History className="size-4" aria-hidden="true" />
              <span>{t("actions.activityLog")}</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`/api/exports/students?locale=${locale}`} download>
              <Download className="size-4" aria-hidden="true" />
              <span>{t("actions.exportStudentsCsv")}</span>
            </a>
          </Button>
        </div>
      </div>

      <DashboardKpiStrip totals={data.totals} kpi={data.kpi} isEmployee={false} />
      <DashboardVisualCharts data={data} />
      <DashboardFinanceSection owedByCurrency={owed} />
      <DashboardAttentionCard
        needsAttention={data.needs_attention}
        warningMonths={data.warning_months}
        isEmployee={false}
      />
    </div>
  );
}
