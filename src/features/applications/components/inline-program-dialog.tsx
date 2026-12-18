"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { createInlineProgramAction } from "../catalog-actions";
import { getDefaultCurrencyForCountry, parseAmountToMinorUnits, SUPPORTED_CURRENCIES } from "../currency";
import type { CascadeProgramOption, SupportedCurrency } from "../types";

function ProgramFormFields(p: {
  name: string; levelId: string; studyFieldId: string; teachingLanguage: string; isFree: boolean; feeText: string; currency: SupportedCurrency;
  levels: Array<{ id: string; code: string; name: string }>; studyFields: Array<{ id: string; code: string; name: string }>;
  onName: (v: string) => void; onLevel: (v: string) => void; onField: (v: string) => void; onLang: (v: string) => void; onFree: (v: boolean) => void; onFee: (v: string) => void; onCurrency: (v: SupportedCurrency) => void;
}) {
  const t = useTranslations("applications");
  return (
    <>
      <FormField id="inline-prog-name" label={t("inlineProgram.name")} required><Input id="inline-prog-name" required placeholder={t("inlineProgram.namePlaceholder")} value={p.name} onChange={(e) => p.onName(e.target.value)} /></FormField>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="inline-prog-level" label={t("fields.level")}>
          <Select value={p.levelId || "none"} onValueChange={(v) => p.onLevel(v === "none" ? "" : v)}>
            <SelectTrigger id="inline-prog-level"><SelectValue placeholder={t("form.selectLevel")} /></SelectTrigger>
            <SelectContent><SelectItem value="none">{t("form.allLevels")}</SelectItem>{p.levels.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        <FormField id="inline-prog-field" label={t("fields.studyField")}>
          <Select value={p.studyFieldId || "none"} onValueChange={(v) => p.onField(v === "none" ? "" : v)}>
            <SelectTrigger id="inline-prog-field"><SelectValue placeholder={t("form.allFields")} /></SelectTrigger>
            <SelectContent><SelectItem value="none">{t("form.allFields")}</SelectItem>{p.studyFields.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      </div>
      <FormField id="inline-prog-lang" label={t("inlineProgram.teachingLanguage")}><Input id="inline-prog-lang" placeholder={t("inlineProgram.teachingLanguagePlaceholder")} value={p.teachingLanguage} onChange={(e) => p.onLang(e.target.value)} /></FormField>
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

function InlineProgramFormBody(p: {
  universityId: string; levels: Array<{ id: string; code: string; name: string }>; studyFields: Array<{ id: string; code: string; name: string }>;
  defaultLevelId: string; defaultStudyFieldId: string; defaultCountryCode: string; onCreated: (program: CascadeProgramOption) => void; onClose: () => void;
}) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [name, setName] = React.useState("");
  const [levelId, setLevelId] = React.useState(p.defaultLevelId);
  const [studyFieldId, setStudyFieldId] = React.useState(p.defaultStudyFieldId);
  const [teachingLanguage, setTeachingLanguage] = React.useState("");
  const [isFree, setIsFree] = React.useState(true);
  const [feeText, setFeeText] = React.useState("");
  const [currency, setCurrency] = React.useState<SupportedCurrency>(() => getDefaultCurrencyForCountry(p.defaultCountryCode));
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); e.stopPropagation();
    const parsedFee = isFree ? null : parseAmountToMinorUnits(feeText, currency);
    if (!isFree && parsedFee === null) return toast({ title: t("errors.invalidAmount"), tone: "danger" });
    setPending(true);
    const res = await createInlineProgramAction({ universityId: p.universityId, name, levelId, studyFieldId, teachingLanguage, isFree, feeAmount: parsedFee, feeCurrency: isFree ? null : currency, locale });
    setPending(false);
    if (!res.ok || !res.program) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.programCreated"), tone: "success" }); p.onCreated(res.program); p.onClose();
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
      <ProgramFormFields name={name} levelId={levelId} studyFieldId={studyFieldId} teachingLanguage={teachingLanguage} isFree={isFree} feeText={feeText} currency={currency} levels={p.levels} studyFields={p.studyFields} onName={setName} onLevel={setLevelId} onField={setStudyFieldId} onLang={setTeachingLanguage} onFree={setIsFree} onFee={setFeeText} onCurrency={setCurrency} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={p.onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending || name.trim().length < 2}>{pending ? tCommon("loading") : t("inlineProgram.submit")}</Button>
      </DialogFooter>
    </form>
  );
}

export function InlineCreateProgramDialog(props: {
  open: boolean; onOpenChange: (o: boolean) => void; universityId: string;
  levels: Array<{ id: string; code: string; name: string }>; studyFields: Array<{ id: string; code: string; name: string }>;
  defaultLevelId: string; defaultStudyFieldId: string; defaultCountryCode: string; onCreated: (program: CascadeProgramOption) => void;
}) {
  const t = useTranslations("applications.inlineProgram");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("title")}</DialogTitle><DialogDescription>{t("description")}</DialogDescription></DialogHeader>
        {props.open ? <InlineProgramFormBody key={`${props.universityId}-${props.defaultLevelId}`} universityId={props.universityId} levels={props.levels} studyFields={props.studyFields} defaultLevelId={props.defaultLevelId} defaultStudyFieldId={props.defaultStudyFieldId} defaultCountryCode={props.defaultCountryCode} onCreated={props.onCreated} onClose={() => props.onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
