"use client";

import { BarChart3 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { EmployeeDashboardData } from "../types";
import { DashboardAttentionCard } from "./dashboard-attention-card";
import { EmployeeVisualCharts } from "./dashboard-charts";
import { DashboardFinanceSection } from "./dashboard-finance-section";
import { DashboardKpiStrip } from "./dashboard-kpi-strip";

export function EmployeeDashboardView({ data }: { data: EmployeeDashboardData }) {
  const t = useTranslations("dashboard");
  const owed = data.kpi?.owed_by_currency ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
        <Button asChild variant="outline" size="sm">
          <Link href="/statistics">
            <BarChart3 className="size-4" aria-hidden="true" />
            <span>{t("actions.seeMyStatistics")}</span>
          </Link>
        </Button>
      </div>
      <DashboardKpiStrip totals={data.totals} kpi={data.kpi} isEmployee />
      <EmployeeVisualCharts totals={data.totals} months={data.recent_months ?? []} />
      {owed.length > 0 ? <DashboardFinanceSection owedByCurrency={owed} isEmployee /> : null}
      <DashboardAttentionCard
        needsAttention={data.needs_attention}
        warningMonths={data.warning_months}
        isEmployee
      />
    </div>
  );
}
