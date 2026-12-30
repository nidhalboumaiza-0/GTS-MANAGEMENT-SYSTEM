"use client";

import { CheckCircle2, CreditCard, ReceiptText, Wallet } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBand } from "@/components/ui/status-band";
import { cn } from "@/lib/utils";
import type { z } from "zod";
import type { portalPaymentsResponseSchema } from "../schemas";

type PaymentsData = z.infer<typeof portalPaymentsResponseSchema>;

const CURRENCY_DECIMALS: Record<string, number> = { TND: 3, EUR: 2, CHF: 2, RON: 2 };

function formatAmount(minor: number, currency: string): string {
  const decimals = CURRENCY_DECIMALS[currency.toUpperCase()] ?? 2;
  const value = minor / 10 ** decimals;
  return `${value.toFixed(decimals)} ${currency.toUpperCase()}`;
}

function BalanceSummaryCard({ balances }: { balances: PaymentsData["balances"] }) {
  const t = useTranslations("portal.payments");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {balances.map((b) => {
        const settled = b.balanceOwed === 0;
        const paidPercent = b.totalPaid > 0 ? Math.min(100, Math.round((b.totalReceived / b.totalPaid) * 100)) : 100;
        return (
          <Card key={b.currency} className="overflow-hidden">
            <StatusBand tone={settled ? "success" : "warning"} icon={settled ? CheckCircle2 : Wallet} label={`${b.currency} — ${t(settled ? "settled" : "remaining")}`} className="py-2" />
            <CardContent className="space-y-3 p-5 text-sm">
              <ProgressBar value={paidPercent} max={100} showValue={false} label={t("progressLabel", { percent: paidPercent })} tone={settled ? "success" : "warning"} />
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{t("feesPaidByAgency")}</span>
                <span dir="ltr" className="shrink-0 font-medium tabular-nums text-foreground">{formatAmount(b.totalPaid, b.currency)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{t("yourPayments")}</span>
                <span dir="ltr" className="shrink-0 font-medium tabular-nums text-foreground">{formatAmount(b.totalReceived, b.currency)}</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-base font-bold">
                <span className="text-foreground">{t("balanceOwed")}</span>
                <span dir="ltr" className={cn("shrink-0 tabular-nums", settled ? "text-success-fg" : "text-warning-fg")}>{formatAmount(b.balanceOwed, b.currency)}</span>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function FeesListCard({ fees }: { fees: PaymentsData["fees"] }) {
  const t = useTranslations("portal.payments");
  const format = useFormatter();
  if (fees.length === 0) return null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-2.5 border-b border-border/70 pb-3">
        <span className="flex size-8 items-center justify-center rounded-control bg-primary-subtle text-primary" aria-hidden="true"><ReceiptText className="size-4" /></span>
        <CardTitle className="text-base">{t("feesListTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y divide-border">
          {fees.map((f, idx) => (
            <li key={`${f.universityName}-${f.paidOn}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm">
              <div className="min-w-0 space-y-0.5">
                <p className="font-medium text-foreground">{f.universityName}</p>
                <p className="text-xs text-muted-foreground">{format.dateTime(new Date(`${f.paidOn}T12:00:00Z`), { dateStyle: "medium" })}</p>
              </div>
              <span dir="ltr" className="shrink-0 font-semibold tabular-nums text-foreground">{formatAmount(f.amount, f.currency)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function ReceivedPaymentsCard({ payments }: { payments: PaymentsData["payments"] }) {
  const t = useTranslations("portal.payments");
  const format = useFormatter();
  if (payments.length === 0) return null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-2.5 border-b border-border/70 pb-3">
        <span className="flex size-8 items-center justify-center rounded-control bg-success-bg text-success-fg" aria-hidden="true"><CreditCard className="size-4" /></span>
        <CardTitle className="text-base">{t("paymentsListTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y divide-border">
          {payments.map((p, idx) => (
            <li key={`${p.receivedOn}-${idx}`} className="flex items-center justify-between gap-2 px-5 py-3.5 text-sm">
              <span className="text-muted-foreground">{format.dateTime(new Date(`${p.receivedOn}T12:00:00Z`), { dateStyle: "medium" })}</span>
              <span dir="ltr" className="shrink-0 font-semibold tabular-nums text-success-fg">{formatAmount(p.amount, p.currency)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function PortalPaymentsView({ data }: { data: PaymentsData }) {
  const t = useTranslations("portal.payments");
  const hasAny = data.balances.length > 0 || data.fees.length > 0 || data.payments.length > 0;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      {!data.allowPayments ? (
        <Card className="bg-surface-subtle"><CardContent className="p-6 text-center text-sm text-muted-foreground">{t("disabledNotice")}</CardContent></Card>
      ) : !hasAny ? (
        <Card className="bg-surface-subtle"><CardContent className="p-6 text-center text-sm text-muted-foreground">{t("emptyState")}</CardContent></Card>
      ) : (
        <><BalanceSummaryCard balances={data.balances} /><FeesListCard fees={data.fees} /><ReceivedPaymentsCard payments={data.payments} /></>
      )}
    </div>
  );
}
