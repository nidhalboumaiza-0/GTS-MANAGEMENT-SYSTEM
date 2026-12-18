"use client";

import { Banknote } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { KpiCard } from "@/components/charts";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrencyAmount } from "@/features/applications";
import { buildStudentsHref } from "@/features/students";
import type { AppLocale } from "@/i18n/routing";
import type { DashboardKpiOwedCurrency } from "../types";

export function DashboardFinanceSection({
  owedByCurrency,
  isEmployee = false,
}: {
  owedByCurrency: DashboardKpiOwedCurrency[];
  isEmployee?: boolean;
}) {
  const t = useTranslations("dashboard");
  const locale = useLocale() as AppLocale;
  const tab = isEmployee ? "mine" : "all";

  if (owedByCurrency.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
          <Banknote className="size-4 shrink-0 text-success" aria-hidden="true" />
          <span>{t("empty.owed")}</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <section aria-label={t("finance.owedByCurrency")} className="space-y-3">
      <h2 className="text-base font-semibold text-foreground">{t("finance.owedByCurrency")}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {owedByCurrency.map((row, idx) => (
          <KpiCard
            key={row.currency}
            label={`${row.currency} · ${t("finance.studentsOwedCount", { count: row.students_count })}`}
            formattedValue={formatCurrencyAmount(row.total_owed_minor, row.currency, locale)}
            numericCount={row.total_owed_minor}
            previousValue={row.prev_owed_minor}
            icon={<Banknote className="size-4" aria-hidden="true" />}
            toneClass="bg-warning-subtle text-warning"
            href={buildStudentsHref({ tab, owedOnly: true })}
            newTrendLabel={t("kpi.newTrend")}
            staggerIndex={idx}
          />
        ))}
      </div>
    </section>
  );
}
