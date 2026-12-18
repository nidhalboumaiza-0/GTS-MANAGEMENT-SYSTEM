"use client";

import * as React from "react";
import { Paperclip, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { DOCUMENT_INPUT_ACCEPT, prepareFileForUpload, uploadFileToSignedUrl } from "@/features/documents";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { formatMinorUnitsToInput, getDefaultCurrencyForCountry, parseAmountToMinorUnits, SUPPORTED_CURRENCIES } from "../currency";
import { finalizeFeeReceiptUploadAction, prepareFeeReceiptUploadAction, recordApplicationFeeAction, recordStudentPaymentAction } from "../fee-actions";
import type { ApplicationFeeItem, ApplicationListItem, CurrencyBalanceSummary, SupportedCurrency } from "../types";

async function uploadReceiptFile(feeId: string, file: File, locale: AppLocale): Promise<string | null> {
  const prepared = await prepareFileForUpload(file);
  if (!prepared.ok) return prepared.errorKey;
  const ticket = await prepareFeeReceiptUploadAction({ feeId, ext: prepared.ext, mimeType: prepared.mimeType, size: prepared.size, locale });
  if (!ticket.ok || !ticket.signedUrl || !ticket.storagePath) return ticket.errorKey ?? "storageError";
  try { await uploadFileToSignedUrl({ signedUrl: ticket.signedUrl, file: prepared.file }); } catch { return "storageError"; }
  const fin = await finalizeFeeReceiptUploadAction({ feeId, storagePath: ticket.storagePath, locale });
  return fin.ok ? null : (fin.errorKey ?? "actionFailed");
}

function ReceiptPickerRow({ receiptFile, onPick }: { receiptFile: File | null; onPick: (f: File | null) => void }) {
  const t = useTranslations("applications.fees");
  const tCommon = useTranslations("common");
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  return (
    <div className="space-y-1.5">
      <label htmlFor="fee-receipt-input" className="text-sm font-medium text-foreground">{t("receiptOptional")}</label>
      <input ref={inputRef} id="fee-receipt-input" type="file" accept={DOCUMENT_INPUT_ACCEPT} className="sr-only" onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}><Paperclip className="size-4" aria-hidden="true" /><span>{t("chooseReceipt")}</span></Button>
        {receiptFile ? (
          <span className="inline-flex items-center gap-1.5 rounded-control border border-border bg-muted/40 px-2.5 py-1 text-xs text-foreground">
            <span className="max-w-48 truncate">{receiptFile.name}</span>
            <button type="button" aria-label={tCommon("clear")} onClick={() => onPick(null)} className="text-muted-foreground hover:text-foreground"><X className="size-3.5" aria-hidden="true" /></button>
          </span>
        ) : null}
      </div>
    </div>
  );
}

function FeeFormFields(p: { amountText: string; currency: SupportedCurrency; paidOn: string; onAmount: (v: string) => void; onCurrency: (v: SupportedCurrency) => void; onPaidOn: (v: string) => void }) {
  const t = useTranslations("applications");
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="fee-amount" label={t("fees.amount")} required><Input id="fee-amount" required dir="ltr" value={p.amountText} onChange={(e) => p.onAmount(e.target.value)} placeholder="50.00" /></FormField>
        <FormField id="fee-currency" label={t("fields.currency")}>
          <Select value={p.currency} onValueChange={(v) => p.onCurrency(v as SupportedCurrency)}>
            <SelectTrigger id="fee-currency"><SelectValue placeholder={t("fields.currency")} /></SelectTrigger>
            <SelectContent>{SUPPORTED_CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      </div>
      <FormField id="fee-paid-on" label={t("fees.paidOn")}><DatePicker id="fee-paid-on" value={p.paidOn} onValueChange={p.onPaidOn} clearable={false} /></FormField>
    </>
  );
}

function MarkFeePaidForm({ application, attachFee, todayTunis, onClose }: { application: ApplicationListItem; attachFee?: ApplicationFeeItem | null; todayTunis: string; onClose: () => void }) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const initCur = (application.expectedFeeCurrency as SupportedCurrency | null) ?? getDefaultCurrencyForCountry(application.countryCode);
  const [amountText, setAmountText] = React.useState(!application.isFree && application.expectedFeeAmount ? formatMinorUnitsToInput(application.expectedFeeAmount, initCur) : "");
  const [currency, setCurrency] = React.useState<SupportedCurrency>(initCur);
  const [paidOn, setPaidOn] = React.useState(todayTunis);
  const [receiptFile, setReceiptFile] = React.useState<File | null>(null);
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (attachFee) {
      if (!receiptFile) return;
      setPending(true);
      const errKey = await uploadReceiptFile(attachFee.id, receiptFile, locale);
      setPending(false);
      if (errKey) return toast({ title: t(`errors.${errKey}`), tone: "danger" });
      toast({ title: t("toasts.receiptUploaded"), tone: "success" }); onClose(); router.refresh(); return;
    }
    const minor = parseAmountToMinorUnits(amountText, currency);
    if (!minor || minor <= 0) return toast({ title: t("errors.invalidAmount"), tone: "danger" });
    setPending(true);
    const res = await recordApplicationFeeAction({ applicationId: application.id, amount: minor, currency, paidOn, locale });
    if (!res.ok || !res.feeId) { setPending(false); return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" }); }
    if (receiptFile) {
      const errKey = await uploadReceiptFile(res.feeId, receiptFile, locale);
      if (errKey) toast({ title: t(`errors.${errKey}`), tone: "warning" });
    }
    setPending(false); toast({ title: t("toasts.feeRecorded"), tone: "success" }); onClose(); router.refresh();
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
      {!attachFee ? <FeeFormFields amountText={amountText} currency={currency} paidOn={paidOn} onAmount={setAmountText} onCurrency={setCurrency} onPaidOn={setPaidOn} /> : null}
      <ReceiptPickerRow receiptFile={receiptFile} onPick={setReceiptFile} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending || (Boolean(attachFee) && !receiptFile)}>{pending ? tCommon("loading") : attachFee ? t("fees.uploadReceipt") : t("fees.confirmPaid")}</Button>
      </DialogFooter>
    </form>
  );
}

export function MarkFeePaidDialog(props: { open: boolean; onOpenChange: (o: boolean) => void; application: ApplicationListItem | null; attachFee?: ApplicationFeeItem | null; todayTunis: string }) {
  const t = useTranslations("applications.fees");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{props.attachFee ? t("attachReceiptTitle") : t("markPaidTitle")}</DialogTitle><DialogDescription>{props.application?.universityName}</DialogDescription></DialogHeader>
        {props.open && props.application ? <MarkFeePaidForm key={props.attachFee?.id ?? props.application.id} application={props.application} attachFee={props.attachFee} todayTunis={props.todayTunis} onClose={() => props.onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PaymentFormFields(p: { amountText: string; currency: SupportedCurrency; receivedOn: string; note: string; onAmount: (v: string) => void; onCurrency: (v: SupportedCurrency) => void; onReceivedOn: (v: string) => void; onNote: (v: string) => void }) {
  const t = useTranslations("applications");
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="pay-amount" label={t("payments.amount")} required><Input id="pay-amount" required dir="ltr" value={p.amountText} onChange={(e) => p.onAmount(e.target.value)} placeholder="50.00" /></FormField>
        <FormField id="pay-currency" label={t("fields.currency")}>
          <Select value={p.currency} onValueChange={(v) => p.onCurrency(v as SupportedCurrency)}>
            <SelectTrigger id="pay-currency"><SelectValue placeholder={t("fields.currency")} /></SelectTrigger>
            <SelectContent>{SUPPORTED_CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      </div>
      <FormField id="pay-date" label={t("payments.receivedOn")}><DatePicker id="pay-date" value={p.receivedOn} onValueChange={p.onReceivedOn} clearable={false} /></FormField>
      <FormField id="pay-note" label={t("fields.note")}><Input id="pay-note" value={p.note} onChange={(e) => p.onNote(e.target.value)} placeholder={t("payments.notePlaceholder")} /></FormField>
    </>
  );
}

function RecordPaymentForm({ studentId, financeByCurrency, defaultCountryCode, todayTunis, onClose }: { studentId: string; financeByCurrency: CurrencyBalanceSummary[]; defaultCountryCode: string; todayTunis: string; onClose: () => void }) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const owedEntry = financeByCurrency.find((f) => f.balanceOwed > 0) ?? financeByCurrency[0];
  const initCur = (owedEntry?.currency as SupportedCurrency | undefined) ?? getDefaultCurrencyForCountry(defaultCountryCode);

  const [currency, setCurrency] = React.useState<SupportedCurrency>(initCur);
  const [amountText, setAmountText] = React.useState(owedEntry && owedEntry.balanceOwed > 0 ? formatMinorUnitsToInput(owedEntry.balanceOwed, initCur) : "");
  const [receivedOn, setReceivedOn] = React.useState(todayTunis);
  const [note, setNote] = React.useState("");
  const [editedAmount, setEditedAmount] = React.useState(false);
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const minor = parseAmountToMinorUnits(amountText, currency);
    if (!minor || minor <= 0) return toast({ title: t("errors.invalidAmount"), tone: "danger" });
    setPending(true);
    const res = await recordStudentPaymentAction({ studentId, amount: minor, currency, receivedOn, note, locale });
    setPending(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.paymentRecorded"), tone: "success" }); onClose(); router.refresh();
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
      <PaymentFormFields amountText={amountText} currency={currency} receivedOn={receivedOn} note={note} onAmount={(v) => { setEditedAmount(true); setAmountText(v); }} onCurrency={(c) => { setCurrency(c); if (!editedAmount) { const e = financeByCurrency.find((f) => f.currency === c); setAmountText(e && e.balanceOwed > 0 ? formatMinorUnitsToInput(e.balanceOwed, c) : ""); } }} onReceivedOn={setReceivedOn} onNote={setNote} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending}>{pending ? tCommon("loading") : t("payments.submit")}</Button>
      </DialogFooter>
    </form>
  );
}

export function RecordPaymentDialog(props: { open: boolean; onOpenChange: (o: boolean) => void; studentId: string; financeByCurrency: CurrencyBalanceSummary[]; defaultCountryCode: string; todayTunis: string }) {
  const t = useTranslations("applications.payments");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("dialogTitle")}</DialogTitle><DialogDescription>{t("dialogDescription")}</DialogDescription></DialogHeader>
        {props.open ? <RecordPaymentForm key={props.studentId} studentId={props.studentId} financeByCurrency={props.financeByCurrency} defaultCountryCode={props.defaultCountryCode} todayTunis={props.todayTunis} onClose={() => props.onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
