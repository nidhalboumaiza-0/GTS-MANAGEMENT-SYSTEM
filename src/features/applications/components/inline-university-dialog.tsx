"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { createInlineUniversityAction } from "../catalog-actions";
import { getDefaultCurrencyForCountry, parseAmountToMinorUnits, SUPPORTED_CURRENCIES } from "../currency";
import type { CascadeUniversityOption, SupportedCurrency } from "../types";

function UniversityFormFields(p: {
  countries: Array<{ id: string; code: string; name: string }>;
  name: string; kind: "university" | "school" | "training_center"; countryId: string; city: string; websiteUrl: string; applicationUrl: string; isFree: boolean; feeText: string; currency: SupportedCurrency;
  onName: (v: string) => void; onKind: (v: "university" | "school" | "training_center") => void; onCountry: (v: string) => void; onCity: (v: string) => void; onWeb: (v: string) => void; onPortal: (v: string) => void; onFree: (v: boolean) => void; onFee: (v: string) => void; onCurrency: (v: SupportedCurrency) => void;
}) {
  const t = useTranslations("applications");
  return (
    <>
      <FormField id="inline-univ-name" label={t("inlineUniversity.name")} required><Input id="inline-univ-name" required placeholder={t("inlineUniversity.namePlaceholder")} value={p.name} onChange={(e) => p.onName(e.target.value)} /></FormField>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="inline-univ-country" label={t("fields.country")}>
          <Select value={p.countryId} onValueChange={p.onCountry}><SelectTrigger id="inline-univ-country"><SelectValue placeholder={t("form.selectCountry")} /></SelectTrigger><SelectContent>{p.countries.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
        </FormField>
        <FormField id="inline-univ-kind" label={t("inlineUniversity.kind")}>
          <Select value={p.kind} onValueChange={(v) => p.onKind(v as "university" | "school" | "training_center")}><SelectTrigger id="inline-univ-kind"><SelectValue placeholder={t("inlineUniversity.kind")} /></SelectTrigger><SelectContent><SelectItem value="university">{t("inlineUniversity.kinds.university")}</SelectItem><SelectItem value="school">{t("inlineUniversity.kinds.school")}</SelectItem><SelectItem value="training_center">{t("inlineUniversity.kinds.training_center")}</SelectItem></SelectContent></Select>
        </FormField>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="inline-univ-city" label={t("inlineUniversity.city")}><Input id="inline-univ-city" placeholder={t("inlineUniversity.cityPlaceholder")} value={p.city} onChange={(e) => p.onCity(e.target.value)} /></FormField>
        <FormField id="inline-univ-website" label={t("inlineUniversity.website")}><Input id="inline-univ-website" type="url" dir="ltr" value={p.websiteUrl} onChange={(e) => p.onWeb(e.target.value)} placeholder="https://..." /></FormField>
      </div>
      <FormField id="inline-univ-portal" label={t("inlineUniversity.portal")}><Input id="inline-univ-portal" type="url" dir="ltr" value={p.applicationUrl} onChange={(e) => p.onPortal(e.target.value)} placeholder="https://..." /></FormField>
      <div className="space-y-2 rounded-control border border-border bg-muted/30 p-3">
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 text-sm text-foreground sm:min-h-0">
          <input type="checkbox" checked={p.isFree} onChange={(e) => p.onFree(e.target.checked)} className="size-4 accent-primary" /><span>{t("fields.isFree")}</span>
        </label>
        {!p.isFree ? (
          <div className="grid grid-cols-2 gap-2">
            <Input aria-label={t("fields.expectedFee")} dir="ltr" value={p.feeText} onChange={(e) => p.onFee(e.target.value)} placeholder="50.00" />
            <Select value={p.currency} onValueChange={(v) => p.onCurrency(v as SupportedCurrency)}><SelectTrigger aria-label={t("fields.currency")}><SelectValue placeholder={t("fields.currency")} /></SelectTrigger><SelectContent>{SUPPORTED_CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
          </div>
        ) : null}
      </div>
    </>
  );
}

function InlineUniversityFormBody(p: {
  countries: Array<{ id: string; code: string; name: string }>; defaultCountryId: string; defaultLevelId: string; defaultStudyFieldId: string;
  defaultKind?: "university" | "school" | "training_center";
  onCreated: (university: CascadeUniversityOption) => void; onClose: () => void;
}) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const cCode = p.countries.find((c) => c.id === p.defaultCountryId)?.code ?? "";
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<"university" | "school" | "training_center">(p.defaultKind ?? "university");
  const [countryId, setCountryId] = React.useState(p.defaultCountryId);
  const [city, setCity] = React.useState("");
  const [websiteUrl, setWebsiteUrl] = React.useState("");
  const [applicationUrl, setApplicationUrl] = React.useState("");
  const [isFree, setIsFree] = React.useState(true);
  const [feeText, setFeeText] = React.useState("");
  const [currency, setCurrency] = React.useState<SupportedCurrency>(() => getDefaultCurrencyForCountry(cCode));
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); e.stopPropagation();
    const parsedFee = isFree ? null : parseAmountToMinorUnits(feeText, currency);
    if (!isFree && parsedFee === null) return toast({ title: t("errors.invalidAmount"), tone: "danger" });
    setPending(true);
    const res = await createInlineUniversityAction({ name, kind, countryId, city, websiteUrl, applicationUrl, isFree, defaultFeeAmount: parsedFee, feeCurrency: isFree ? null : currency, levelIds: p.defaultLevelId ? [p.defaultLevelId] : [], studyFieldIds: p.defaultStudyFieldId ? [p.defaultStudyFieldId] : [], locale });
    setPending(false);
    if (!res.ok || !res.university) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.universityCreated"), tone: "success" }); p.onCreated(res.university); p.onClose();
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
      <UniversityFormFields countries={p.countries} name={name} kind={kind} countryId={countryId} city={city} websiteUrl={websiteUrl} applicationUrl={applicationUrl} isFree={isFree} feeText={feeText} currency={currency} onName={setName} onKind={setKind} onCountry={setCountryId} onCity={setCity} onWeb={setWebsiteUrl} onPortal={setApplicationUrl} onFree={setIsFree} onFee={setFeeText} onCurrency={setCurrency} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={p.onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending || name.trim().length < 2}>{pending ? tCommon("loading") : t("inlineUniversity.submit")}</Button>
      </DialogFooter>
    </form>
  );
}

export function InlineCreateUniversityDialog(props: {
  open: boolean; onOpenChange: (o: boolean) => void; countries: Array<{ id: string; code: string; name: string }>;
  defaultCountryId: string; defaultLevelId: string; defaultStudyFieldId: string;
  defaultKind?: "university" | "school" | "training_center"; onCreated: (university: CascadeUniversityOption) => void;
}) {
  const t = useTranslations("applications.inlineUniversity");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("title")}</DialogTitle><DialogDescription>{t("description")}</DialogDescription></DialogHeader>
        {props.open ? <InlineUniversityFormBody key={`${props.defaultCountryId}-${props.defaultLevelId}-${props.defaultStudyFieldId}-${props.defaultKind ?? "university"}`} countries={props.countries} defaultCountryId={props.defaultCountryId} defaultLevelId={props.defaultLevelId} defaultStudyFieldId={props.defaultStudyFieldId} defaultKind={props.defaultKind} onCreated={props.onCreated} onClose={() => props.onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
