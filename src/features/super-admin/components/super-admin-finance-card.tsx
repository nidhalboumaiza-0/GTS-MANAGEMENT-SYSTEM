"use client";

import { Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatCurrencyAmount } from "@/features/applications";
import type { AppLocale } from "@/i18n/routing";
import type { SuperAdminCurrencySummary } from "../types";

function CurrencyFinanceTile({ item }: { item: SuperAdminCurrencySummary }) {
  const t = useTranslations("superAdmin.finance");
  const locale = useLocale() as AppLocale;
  const paid = formatCurrencyAmount(item.totalPaid, item.currency, locale);
  const received = formatCurrencyAmount(item.totalReceived, item.currency, locale);
  const balance = formatCurrencyAmount(Math.abs(item.balanceOwed), item.currency, locale);
  const recoveryRate = item.totalPaid > 0 ? Math.min(100, Math.round((item.totalReceived / item.totalPaid) * 100)) : 0;

  return (
    <div className="space-y-3 rounded-card border border-border bg-surface-subtle/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">{item.currency}</span>
        <span className="text-xs font-medium tabular-nums text-muted-foreground">{t("recoveryRate", { rate: recoveryRate })}</span>
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{t("feesPaidByAgency")}</span>
          <span className="font-semibold tabular-nums text-foreground" dir="ltr">{paid}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{t("receivedFromStudents")}</span>
          <span className="font-semibold tabular-nums text-success-fg" dir="ltr">{received}</span>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border pt-1.5">
          <span className="font-medium text-foreground">{item.balanceOwed > 0 ? t("stillOwed") : t("surplus")}</span>
          <span className={item.balanceOwed > 0 ? "font-semibold tabular-nums text-warning-fg" : "font-semibold tabular-nums text-success-fg"} dir="ltr">
            {balance}
          </span>
        </div>
      </div>
      <ProgressBar value={recoveryRate} max={100} showValue={false} tone={recoveryRate >= 80 ? "success" : "primary"} />
    </div>
  );
}

export function SuperAdminFinanceCard({ items, title }: { items: SuperAdminCurrencySummary[]; title?: string }) {
  const t = useTranslations("superAdmin.finance");
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div className="space-y-0.5">
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="size-4 text-primary" aria-hidden="true" />
            <span>{title ?? t("title")}</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">{t("separateCurrenciesNote")}</p>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => <CurrencyFinanceTile key={item.currency} item={item} />)}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
