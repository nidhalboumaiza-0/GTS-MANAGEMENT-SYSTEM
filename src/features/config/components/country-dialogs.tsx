"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { CountryFlag } from "@/components/ui/country-flag";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { addCountryAction, updateCountryAction } from "../actions";
import { getIsoCountryCatalog, type IsoCountryEntry } from "../iso-countries";
import type { ConfigCountry } from "../types";

function LocalizedNamesInputs(p: {
  prefix: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  sortOrder: string;
  onNameFrChange: (v: string) => void;
  onNameEnChange: (v: string) => void;
  onNameArChange: (v: string) => void;
  onSortOrderChange: (v: string) => void;
}) {
  const t = useTranslations("config");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FormField id={`${p.prefix}-fr`} label={t("fields.nameFr")} required>
        <Input id={`${p.prefix}-fr`} placeholder={t("countries.placeholders.nameFr")} value={p.nameFr} onChange={(e) => p.onNameFrChange(e.target.value)} required />
      </FormField>
      <FormField id={`${p.prefix}-en`} label={t("fields.nameEn")} required>
        <Input id={`${p.prefix}-en`} placeholder={t("countries.placeholders.nameEn")} value={p.nameEn} onChange={(e) => p.onNameEnChange(e.target.value)} required />
      </FormField>
      <FormField id={`${p.prefix}-ar`} label={t("fields.nameAr")} required>
        <Input id={`${p.prefix}-ar`} dir="rtl" placeholder={t("countries.placeholders.nameAr")} value={p.nameAr} onChange={(e) => p.onNameArChange(e.target.value)} required />
      </FormField>
      <FormField id={`${p.prefix}-order`} label={t("fields.sortOrder")} required>
        <Input id={`${p.prefix}-order`} type="number" dir="ltr" min={0} max={9999} placeholder={t("countries.placeholders.sortOrder")} value={p.sortOrder} onChange={(e) => p.onSortOrderChange(e.target.value)} required />
      </FormField>
    </div>
  );
}

function getIsoDisplayName(entry: IsoCountryEntry, locale: AppLocale): string {
  return locale === "fr" ? entry.nameFr : locale === "ar" ? entry.nameAr : entry.nameEn;
}

function useAddCountryState(existingCodes: string[], defaultSortOrder: number, onClose: () => void) {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [selectedCode, setSelectedCode] = React.useState("");
  const [nameFr, setNameFr] = React.useState("");
  const [nameEn, setNameEn] = React.useState("");
  const [nameAr, setNameAr] = React.useState("");
  const [sortOrder, setSortOrder] = React.useState(String(defaultSortOrder));
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  const options = React.useMemo<ComboboxOption[]>(() => {
    const existing = new Set(existingCodes.map((c) => c.toLowerCase()));
    return getIsoCountryCatalog().filter((e) => !existing.has(e.code)).map((e) => ({
      value: e.code, label: getIsoDisplayName(e, locale), icon: <CountryFlag code={e.code} size="sm" />, keywords: `${e.nameFr} ${e.nameEn} ${e.nameAr} ${e.code}`,
    }));
  }, [existingCodes, locale]);

  function handlePickCountry(code: string) {
    setSelectedCode(code);
    setErrorKey(null);
    const match = getIsoCountryCatalog().find((e) => e.code === code);
    if (!match) return;
    setNameFr(match.nameFr); setNameEn(match.nameEn); setNameAr(match.nameAr); setSortOrder(String(defaultSortOrder));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCode) { setErrorKey("countryRequired"); return; }
    setSaving(true);
    const res = await addCountryAction({ code: selectedCode, nameFr, nameEn, nameAr, sortOrder: Number(sortOrder), locale });
    setSaving(false);
    if (res.errorKey) { setErrorKey(res.errorKey); return; }
    toast({ title: t("countries.toasts.addedTitle"), description: t("countries.toasts.addedDescription", { name: nameEn }), tone: "success" });
    onClose();
    router.refresh();
  }

  return { selectedCode, nameFr, setNameFr, nameEn, setNameEn, nameAr, setNameAr, sortOrder, setSortOrder, saving, errorKey, options, handlePickCountry, handleSubmit };
}

function AddCountryFormBody({ existingCodes, defaultSortOrder, onClose }: { existingCodes: string[]; defaultSortOrder: number; onClose: () => void }) {
  const t = useTranslations("config");
  const tCommon = useTranslations("common");
  const f = useAddCountryState(existingCodes, defaultSortOrder, onClose);

  return (
    <form onSubmit={f.handleSubmit} className="mt-4 space-y-4">
      <FormField id="iso-country-picker" label={t("countries.addDialog.isoLabel")} hint={t("countries.addDialog.isoHint")} required>
        <Combobox id="iso-country-picker" options={f.options} value={f.selectedCode} onValueChange={f.handlePickCountry} placeholder={t("countries.addDialog.isoPlaceholder")} searchPlaceholder={t("countries.addDialog.isoSearchPlaceholder")} />
      </FormField>
      {f.selectedCode ? (
        <>
          <div className="flex items-center gap-2 rounded-control border border-border bg-muted/40 px-3 py-2 text-sm">
            <CountryFlag code={f.selectedCode} size="md" />
            <span className="font-mono text-xs uppercase text-muted-foreground">{f.selectedCode}</span>
          </div>
          <LocalizedNamesInputs prefix="add-country" nameFr={f.nameFr} nameEn={f.nameEn} nameAr={f.nameAr} sortOrder={f.sortOrder} onNameFrChange={f.setNameFr} onNameEnChange={f.setNameEn} onNameArChange={f.setNameAr} onSortOrderChange={f.setSortOrder} />
        </>
      ) : null}
      {f.errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`errors.${f.errorKey}`)}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={f.saving || !f.selectedCode}>{f.saving ? t("actions.saving") : t("countries.addDialog.submit")}</Button>
      </DialogFooter>
    </form>
  );
}

export function AddCountryDialog({
  open,
  existingCodes,
  defaultSortOrder,
  onOpenChange,
}: {
  open: boolean;
  existingCodes: string[];
  defaultSortOrder: number;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("config");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("countries.addDialog.title")}</DialogTitle>
          <DialogDescription>{t("countries.addDialog.description")}</DialogDescription>
        </DialogHeader>
        {open ? <AddCountryFormBody existingCodes={existingCodes} defaultSortOrder={defaultSortOrder} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function EditCountryFormBody({ country, onClose }: { country: ConfigCountry; onClose: () => void }) {
  const t = useTranslations("config");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [nameFr, setNameFr] = React.useState(country.nameFr);
  const [nameEn, setNameEn] = React.useState(country.nameEn);
  const [nameAr, setNameAr] = React.useState(country.nameAr);
  const [sortOrder, setSortOrder] = React.useState(String(country.sortOrder));
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await updateCountryAction({ id: country.id, nameFr, nameEn, nameAr, sortOrder: Number(sortOrder), locale });
    setSaving(false);
    if (res.errorKey) { setErrorKey(res.errorKey); return; }
    toast({ title: t("countries.toasts.updatedTitle"), description: t("countries.toasts.updatedDescription"), tone: "success" });
    onClose();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div className="flex items-center gap-2 rounded-control border border-border bg-muted/40 px-3 py-2 text-sm">
        <CountryFlag code={country.code} size="md" />
        <span className="font-mono text-xs uppercase text-muted-foreground">{country.code}</span>
      </div>
      <LocalizedNamesInputs prefix="edit-country" nameFr={nameFr} nameEn={nameEn} nameAr={nameAr} sortOrder={sortOrder} onNameFrChange={setNameFr} onNameEnChange={setNameEn} onNameArChange={setNameAr} onSortOrderChange={setSortOrder} />
      {errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`errors.${errorKey}`)}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={saving}>{saving ? t("actions.saving") : t("actions.save")}</Button>
      </DialogFooter>
    </form>
  );
}

export function EditCountryDialog({ country, onClose }: { country: ConfigCountry | null; onClose: () => void }) {
  const t = useTranslations("config");
  return (
    <Dialog open={country !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("countries.editDialog.title")}</DialogTitle>
          <DialogDescription>{t("countries.editDialog.description")}</DialogDescription>
        </DialogHeader>
        {country ? <EditCountryFormBody key={country.id} country={country} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}
