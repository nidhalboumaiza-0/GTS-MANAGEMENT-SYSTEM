"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Plus, Trash2, Wallet } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { formatCurrencyAmount } from "../currency";
import { deleteStudentPaymentAction } from "../fee-actions";
import type { CurrencyBalanceSummary, StudentPaymentItem } from "../types";

function CurrencyBalanceCard({ row, locale }: { row: CurrencyBalanceSummary; locale: AppLocale }) {
  const t = useTranslations("applications.finance");
  const owed = row.balanceOwed > 0;
  return (
    <div className="space-y-2 rounded-control border border-border bg-muted/20 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm font-semibold text-foreground">{row.currency}</span>
        <Badge tone={owed ? "warning" : "success"}>
          {owed ? <AlertCircle className="size-3.5" aria-hidden="true" /> : <CheckCircle2 className="size-3.5" aria-hidden="true" />}
          <span>{owed ? t("balanceOwedBadge") : t("settledBadge")}</span>
        </Badge>
      </div>
      <dl className="space-y-1 text-sm tabular-nums">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">{t("paidByAgency")}</dt>
          <dd className="font-medium text-foreground" dir="ltr">{formatCurrencyAmount(row.totalPaid, row.currency, locale)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">{t("receivedFromStudent")}</dt>
          <dd className="font-medium text-foreground" dir="ltr">{formatCurrencyAmount(row.totalReceived, row.currency, locale)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border pt-1.5">
          <dt className="font-medium text-foreground">{t("balanceOwed")}</dt>
          <dd className={owed ? "font-semibold text-warning-fg" : "font-semibold text-success-fg"} dir="ltr">
            {formatCurrencyAmount(row.balanceOwed, row.currency, locale)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function PaymentsHistoryList({
  payments, canEdit, locale, onRequestDelete,
}: {
  payments: StudentPaymentItem[]; canEdit: boolean; locale: AppLocale; onRequestDelete: (id: string) => void;
}) {
  const t = useTranslations("applications.finance");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  if (payments.length === 0) return null;

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("paymentsHistory")}</h4>
      <ul className="divide-y divide-border">
        {payments.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold tabular-nums text-foreground" dir="ltr">{formatCurrencyAmount(p.amount, p.currency, locale)}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{format.dateTime(new Date(`${p.receivedOn}T12:00:00Z`), { dateStyle: "medium" })}</span>
                {p.recordedByName ? <span className="text-xs text-muted-foreground">· {p.recordedByName}</span> : null}
              </div>
              {p.note ? <p className="text-xs text-muted-foreground">{p.note}</p> : null}
            </div>
            {canEdit ? (
              <Button type="button" size="sm" variant="ghost" aria-label={tCommon("delete")} onClick={() => onRequestDelete(p.id)}>
                <Trash2 className="size-3.5 text-danger-fg" aria-hidden="true" />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StudentFinanceSummary({
  financeByCurrency, payments, canEdit, onOpenRecordPayment,
}: {
  financeByCurrency: CurrencyBalanceSummary[]; payments: StudentPaymentItem[]; canEdit: boolean; onOpenRecordPayment: () => void;
}) {
  const t = useTranslations("applications.finance");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  async function handleConfirmDelete() {
    if (!deleteId) return;
    setDeleting(true);
    const res = await deleteStudentPaymentAction({ paymentId: deleteId, locale });
    setDeleting(false);
    setDeleteId(null);
    if (!res.ok) return toast({ title: t("deletePaymentError"), tone: "danger" });
    toast({ title: t("paymentDeleted"), tone: "success" });
    router.refresh();
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2"><Wallet className="size-4 text-muted-foreground" aria-hidden="true" /><CardTitle>{t("title")}</CardTitle></div>
        {canEdit ? <Button type="button" size="sm" variant="outline" onClick={onOpenRecordPayment}><Plus className="size-4" aria-hidden="true" /><span>{t("recordPayment")}</span></Button> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {financeByCurrency.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {financeByCurrency.map((row) => <CurrencyBalanceCard key={row.currency} row={row} locale={locale} />)}
          </div>
        )}
        <PaymentsHistoryList payments={payments} canEdit={canEdit} locale={locale} onRequestDelete={setDeleteId} />
      </CardContent>
      <ConfirmDialog open={Boolean(deleteId)} onOpenChange={(o) => { if (!o) setDeleteId(null); }} title={t("deletePaymentTitle")} description={t("deletePaymentDescription")} confirmLabel={tCommon("delete")} destructive pending={deleting} onConfirm={handleConfirmDelete} />
    </Card>
  );
}
