"use client";

import * as React from "react";
import { Banknote, Save } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  currencyDecimals,
  formatMinorToMajorInput,
  parseMajorInputToMinor,
  SUPPORTED_FEE_CURRENCIES,
  type SupportedFeeCurrency,
} from "../fee-currency";
import type { UniversityDetail } from "../types";
import type { UniversityFormState } from "./university-form-helpers";

function FeeInputsRow(p: {
  form: UniversityFormState;
  displayValue: string;
  onAmountChange: (val: string) => void;
  onAmountBlur: () => void;
  onCurrencyChange: (nextCurrency: string) => void;
}) {
  const t = useTranslations("universities");
  const needsCurrency = p.form.defaultFeeAmount !== null && p.form.defaultFeeAmount > 0 && !p.form.feeCurrency;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <label htmlFor="uni-fee-amount" className="text-xs font-medium text-muted-foreground">{t("form.feeAmountLabel")}</label>
        <Input
          id="uni-fee-amount" type="text" inputMode="decimal" dir="ltr"
          value={p.displayValue} onChange={(e) => p.onAmountChange(e.target.value)}
          onBlur={p.onAmountBlur} placeholder={t("form.feeAmountPlaceholder")}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="uni-fee-currency" className="text-xs font-medium text-muted-foreground">{t("form.feeCurrencyLabel")}</label>
        <Select value={p.form.feeCurrency ?? ""} onValueChange={p.onCurrencyChange}>
          <SelectTrigger id="uni-fee-currency"><SelectValue placeholder={t("form.feeCurrencyPlaceholder")} /></SelectTrigger>
          <SelectContent>{SUPPORTED_FEE_CURRENCIES.map((code) => <SelectItem key={code} value={code}>{code}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {needsCurrency ? <p role="alert" className="text-xs font-medium text-warning-fg sm:col-span-2">{t("aiCatalog.chooseCurrencyWarning")}</p> : null}
    </div>
  );
}

export function UniversityFeeFields({
  form, onPatch,
}: {
  form: UniversityFormState; onPatch: (patch: Partial<UniversityFormState>) => void;
}) {
  const t = useTranslations("universities");
  const isFree = form.isFree || form.defaultFeeAmount === 0;
  const [draftText, setDraftText] = React.useState<string | null>(null);
  const displayValue = draftText ?? (form.defaultFeeAmount && form.defaultFeeAmount > 0 ? formatMinorToMajorInput(form.defaultFeeAmount, form.feeCurrency) : "");

  const handleToggleFree = (checked: boolean) => {
    setDraftText(null);
    onPatch(checked ? { isFree: true, defaultFeeAmount: 0 } : { isFree: false, defaultFeeAmount: null });
  };
  const handleAmountChange = (val: string) => {
    setDraftText(val);
    const minor = parseMajorInputToMinor(val, form.feeCurrency);
    onPatch({ defaultFeeAmount: minor, isFree: minor === 0 });
  };
  const handleCurrencyChange = (nextCurrency: string) => {
    const raw = draftText ?? displayValue;
    onPatch({ feeCurrency: nextCurrency as SupportedFeeCurrency, defaultFeeAmount: raw.trim() ? parseMajorInputToMinor(raw, nextCurrency) : form.defaultFeeAmount });
  };

  return (
    <div className="space-y-3 rounded-control border border-border bg-surface-subtle p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">{t("form.feeSectionTitle")}</p>
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 text-sm text-foreground sm:min-h-0">
          <input type="checkbox" checked={isFree} onChange={(e) => handleToggleFree(e.target.checked)} className="size-4 accent-primary" />
          <span>{t("form.feeFreeLabel")}</span>
        </label>
      </div>
      {!isFree ? (
        <FeeInputsRow form={form} displayValue={displayValue} onAmountChange={handleAmountChange} onAmountBlur={() => setDraftText(null)} onCurrencyChange={handleCurrencyChange} />
      ) : null}
    </div>
  );
}

export function UniversityFeeLine({ detail }: { detail: UniversityDetail }) {
  const t = useTranslations("universities.detail");
  const format = useFormatter();
  if (detail.isFree || detail.defaultFeeAmount === 0) {
    return (
      <div className="flex items-center gap-2">
        <Banknote className="size-4 text-muted-foreground" aria-hidden="true" />
        <Badge tone="success">{t("feeFree")}</Badge>
      </div>
    );
  }
  if (detail.defaultFeeAmount === null || !detail.feeCurrency) return null;
  const code = detail.feeCurrency.trim().toUpperCase();
  const dec = currencyDecimals(code);
  return (
    <div className="flex items-center gap-2">
      <Banknote className="size-4 text-muted-foreground" aria-hidden="true" />
      <span className="text-muted-foreground">{t("applicationFee")}:</span>
      <span className="font-medium tabular-nums text-foreground" dir="ltr">
        {format.number(detail.defaultFeeAmount / 10 ** dec, { style: "currency", currency: code, minimumFractionDigits: dec, maximumFractionDigits: dec })}
      </span>
    </div>
  );
}

export function UniversityNotesTextareas({ form, onPatch }: { form: UniversityFormState; onPatch: (patch: Partial<UniversityFormState>) => void }) {
  const t = useTranslations("universities");
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("detail.howToApply")}</label>
        <textarea rows={3} value={form.howToApply} onChange={(e) => onPatch({ howToApply: e.target.value })} placeholder={t("form.howToApplyPlaceholder")} className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("detail.languageRequirement")}</label>
        <textarea rows={2} value={form.languageRequirement} onChange={(e) => onPatch({ languageRequirement: e.target.value })} placeholder={t("form.languageRequirementPlaceholder")} className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("detail.staffNotesTitle")}</label>
        <textarea rows={3} value={form.notes} onChange={(e) => onPatch({ notes: e.target.value })} placeholder={t("form.notesPlaceholder")} className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
      </div>
    </div>
  );
}

export function SaveButtonRow(p: {
  pending: boolean; missingName: boolean; missingCountry: boolean; missingCurrency: boolean; missingLevelForDocs: boolean;
}) {
  const t = useTranslations("universities");
  const missing: string[] = [];
  if (p.missingName) missing.push(t("form.missingName"));
  if (p.missingCountry) missing.push(t("form.missingCountry"));
  if (p.missingCurrency) missing.push(t("form.missingCurrency"));
  if (p.missingLevelForDocs) missing.push(t("form.missingLevelForDocs"));
  const disabled = p.pending || p.missingName || p.missingCountry || p.missingCurrency;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={disabled}>
        <Save className="size-4" aria-hidden="true" />
        <span>{p.pending ? t("form.saving") : t("form.save")}</span>
      </Button>
      {missing.length > 0 ? <p className="text-xs font-medium text-warning-fg">{missing.join(" · ")}</p> : null}
    </div>
  );
}
