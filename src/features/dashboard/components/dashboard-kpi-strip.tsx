"use client";

import { Banknote, CheckCircle2, FolderOpen, Users } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { KpiCard, type KpiCardProps } from "@/components/charts";
import { formatCurrencyAmount } from "@/features/applications";
import { buildStudentsHref } from "@/features/students";
import type { AppLocale } from "@/i18n/routing";
import type { DashboardKpiMetrics, DashboardTotals } from "../types";

function buildFeesSummary(kpi: DashboardKpiMetrics | undefined, locale: AppLocale, zeroLabel: string) {
  const owed = kpi?.owed_by_currency ?? [];
  if (owed.length === 0) {
    return { mainValue: zeroLabel, current: 0, previous: 0, extraLine: null as string | null };
  }
  const primary = owed[0];
  const rest = owed.slice(1).map((c) => formatCurrencyAmount(c.total_owed_minor, c.currency, locale));
  return {
    mainValue: formatCurrencyAmount(primary.total_owed_minor, primary.currency, locale),
    current: primary.total_owed_minor,
    previous: primary.prev_owed_minor,
    extraLine: rest.length > 0 ? rest.join(" · ") : null,
  };
}

function buildKpiItems(p: {
  totals: DashboardTotals;
  kpi?: DashboardKpiMetrics;
  tab: "all" | "mine";
  locale: AppLocale;
  t: (k: string) => string;
  fmt: (n: number) => string;
}): Array<{ id: string; card: KpiCardProps }> {
  const fees = buildFeesSummary(p.kpi, p.locale, p.t("kpi.noFeesOwed"));
  return [
    { id: "total", card: { label: p.t("kpi.total"), value: p.totals.total, previousValue: p.kpi?.total_prev_month, formatter: p.fmt, sparkline: p.kpi?.registrations_sparkline, icon: <Users className="size-4" aria-hidden="true" />, toneClass: "bg-primary-subtle text-primary", href: buildStudentsHref({ tab: p.tab }) } },
    { id: "open", card: { label: p.t("kpi.open"), value: p.totals.open, formatter: p.fmt, icon: <FolderOpen className="size-4" aria-hidden="true" />, toneClass: "bg-info-subtle text-info", href: buildStudentsHref({ tab: p.tab, status: "open" }) } },
    { id: "completed", card: { label: p.t("kpi.completedThisMonth"), value: p.kpi?.completed_this_month ?? p.totals.completed, previousValue: p.kpi?.completed_prev_month, formatter: p.fmt, sparkline: p.kpi?.completed_sparkline, icon: <CheckCircle2 className="size-4" aria-hidden="true" />, toneClass: "bg-success-subtle text-success", href: buildStudentsHref({ tab: p.tab, status: "completed" }) } },
    { id: "fees", card: { label: p.t("kpi.feesOwed"), formattedValue: fees.mainValue, numericCount: fees.current, previousValue: fees.previous, extraLine: fees.extraLine, icon: <Banknote className="size-4" aria-hidden="true" />, toneClass: "bg-warning-subtle text-warning", href: buildStudentsHref({ tab: p.tab, owedOnly: true }) } },
  ];
}

export function DashboardKpiStrip({
  totals,
  kpi,
  isEmployee,
}: {
  totals: DashboardTotals;
  kpi?: DashboardKpiMetrics;
  isEmployee: boolean;
}) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const locale = useLocale() as AppLocale;
  const items = buildKpiItems({ totals, kpi, tab: isEmployee ? "mine" : "all", locale, t, fmt: (n) => format.number(n) });

  return (
    <section aria-label={t("kpi.sectionLabel")} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item, idx) => (
        <KpiCard key={item.id} {...item.card} newTrendLabel={t("kpi.newTrend")} staggerIndex={idx} />
      ))}
    </section>
  );
}
