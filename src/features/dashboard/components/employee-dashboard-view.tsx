"use client";

import { useTranslations } from "next-intl";
import type { EmployeeDashboardData } from "../types";
import { DashboardAttentionLists } from "./dashboard-attention-lists";
import { DashboardKpiStrip } from "./dashboard-kpi-strip";

export function EmployeeDashboardView({ data }: { data: EmployeeDashboardData }) {
  const t = useTranslations("dashboard");

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("employeeSubtitle")}</p>
      </div>
      <DashboardKpiStrip totals={data.totals} isEmployee />
      <DashboardAttentionLists
        needsAttention={data.needs_attention}
        warningMonths={data.warning_months}
        isEmployee
      />
    </div>
  );
}
