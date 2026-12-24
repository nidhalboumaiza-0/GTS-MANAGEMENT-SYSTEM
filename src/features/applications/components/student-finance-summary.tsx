"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Plus, Trash2, Wallet } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusBand } from "@/components/ui/status-band";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { formatCurrencyAmount } from "../currency";
import { deleteStudentPaymentAction } from "../fee-actions";
import type { CurrencyBalanceSummary, StudentPaymentItem } from "../types";

function BalanceLine({ label, amount, className }: { label: string; amount: string; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-2", className)}>
      <dt>{label}</dt>
      <dd dir="ltr">{amount}</dd>
    </div>
  );
}

/** One currency: what the agency paid, what came back, and what is still owed. */
function CurrencyBalance({ row, locale }: { row: CurrencyBalanceSummary; locale: AppLocale }) {
  const t = useTranslations("applications.finance");
  const owed = row.balanceOwed > 0;
  const amount = (value: number) => formatCurrencyAmount(value, row.currency, locale);
  return (
    <div>
      <StatusBand tone={owed ? "warning" : "success"} icon={owed ? AlertCircle : CheckCircle2} label={t(owed ? "balanceOwedBadge" : "settledBadge")} className="border-t sm:px-5">
        <span className="font-mono text-xs font-semibold">{row.currency}</span>
      </StatusBand>
      <dl className="space-y-2 px-4 py-4 text-sm tabular-nums text-muted-foreground sm:px-5">
        <BalanceLine label={t("paidByAgency")} amount={amount(row.totalPaid)} />
        <BalanceLine label={t("receivedFromStudent")} amount={amount(row.totalReceived)} />
        <BalanceLine label={t("balanceOwed")} amount={amount(row.balanceOwed)} className="border-t border-border pt-2 text-base font-semibold text-foreground" />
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
    <div className="space-y-1 border-t border-border px-5 py-4">
      <h4 className="text-xs font-medium text-muted-foreground">{t("paymentsHistory")}</h4>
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
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center gap-2 py-4">
        <Wallet className="size-4 text-muted-foreground" aria-hidden="true" />
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      {financeByCurrency.length === 0 ? <p className="px-5 pb-4 text-sm text-muted-foreground">{t("empty")}</p> : null}
      {financeByCurrency.map((row) => <CurrencyBalance key={row.currency} row={row} locale={locale} />)}
      <PaymentsHistoryList payments={payments} canEdit={canEdit} locale={locale} onRequestDelete={setDeleteId} />
      {canEdit ? (
        <div className="border-t border-border p-4">
          <Button type="button" size="sm" variant="outline" className="w-full whitespace-normal" onClick={onOpenRecordPayment}>
            <Plus className="size-4" aria-hidden="true" /><span>{t("recordPayment")}</span>
          </Button>
        </div>
      ) : null}
      <ConfirmDialog open={Boolean(deleteId)} onOpenChange={(o) => { if (!o) setDeleteId(null); }} title={t("deletePaymentTitle")} description={t("deletePaymentDescription")} confirmLabel={tCommon("delete")} destructive pending={deleting} onConfirm={handleConfirmDelete} />
    </Card>
  );
}
