"use client";

import * as React from "react";
import { CheckCircle2, CircleDashed, Download, Paperclip } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { formatCurrencyAmount } from "../currency";
import { createFeeReceiptSignedUrlAction } from "../fee-actions";
import type { ApplicationFeeItem, ApplicationListItem } from "../types";

const FEE_ACTION_CLASS =
  "inline-flex min-h-touch items-center gap-1.5 rounded-sm text-start text-xs font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:min-h-0 sm:pt-1";

export interface FeeHandlers {
  canEdit: boolean;
  onMarkPaid: (app: ApplicationListItem) => void;
  onAttachReceipt: (app: ApplicationListItem, fee: ApplicationFeeItem) => void;
}

function PaidFee({ app, fee, canEdit, onAttachReceipt }: { app: ApplicationListItem; fee: ApplicationFeeItem } & Pick<FeeHandlers, "canEdit" | "onAttachReceipt">) {
  const t = useTranslations("applications");
  const locale = useLocale() as AppLocale;
  const format = useFormatter();
  const { toast } = useToast();
  const [opening, setOpening] = React.useState(false);
  const paidOn = format.dateTime(new Date(`${fee.paidOn}T12:00:00Z`), { dateStyle: "medium" });

  async function handleOpenReceipt() {
    setOpening(true);
    const res = await createFeeReceiptSignedUrlAction({ feeId: fee.id, mode: "download", locale });
    setOpening(false);
    if (!res.ok || !res.signedUrl) return toast({ title: t(`errors.${res.errorKey ?? "storageError"}`), tone: "danger" });
    window.open(res.signedUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <p className="tabular-nums"><bdi>{formatCurrencyAmount(fee.amount, fee.currency, locale)}</bdi></p>
      <p className="flex items-center gap-1 text-xs text-success-fg">
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{t("fees.paidOnDate", { date: paidOn })}</span>
      </p>
      {fee.receiptPath ? (
        <button type="button" className={FEE_ACTION_CLASS} disabled={opening} onClick={() => void handleOpenReceipt()}>
          <Download className="size-3.5" aria-hidden="true" /><span>{t("fees.receipt")}</span>
        </button>
      ) : canEdit ? (
        <button type="button" className={FEE_ACTION_CLASS} onClick={() => onAttachReceipt(app, fee)}>
          <Paperclip className="size-3.5" aria-hidden="true" /><span>{t("fees.attachReceiptShort")}</span>
        </button>
      ) : null}
    </>
  );
}

/** What the application costs and whether the agency has already paid it. */
export function ApplicationFeeValue({ app, canEdit, onMarkPaid, onAttachReceipt }: { app: ApplicationListItem } & FeeHandlers) {
  const t = useTranslations("applications.fees");
  const locale = useLocale() as AppLocale;
  const paidFee = app.fees[0];
  if (paidFee) return <PaidFee app={app} fee={paidFee} canEdit={canEdit} onAttachReceipt={onAttachReceipt} />;

  const isFree = app.isFree || app.expectedFeeAmount === null || !app.expectedFeeCurrency;
  return (
    <>
      <p className="tabular-nums">
        <bdi>{isFree ? t("free") : formatCurrencyAmount(app.expectedFeeAmount ?? 0, app.expectedFeeCurrency ?? "", locale)}</bdi>
      </p>
      {!isFree ? (
        <p className="flex items-center gap-1 text-xs text-warning-fg">
          <CircleDashed className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("unpaid")}</span>
        </p>
      ) : null}
      {canEdit ? (
        <button type="button" className={FEE_ACTION_CLASS} onClick={() => onMarkPaid(app)}><span>{t(isFree ? "addPaidButton" : "markPaidButton")}</span></button>
      ) : null}
    </>
  );
}
