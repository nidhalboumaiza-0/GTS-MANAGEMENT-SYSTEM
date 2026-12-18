"use client";

import * as React from "react";
import { FilePlus2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { CountryLabel } from "@/components/ui/country-flag";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { createVisaFileAction } from "../actions";
import type { VisaTypeOption } from "../types";

function VisaFileFormFields(p: {
  countryId: string;
  countries: Array<{ id: string; code: string; name: string }>;
  filteredTypes: VisaTypeOption[];
  effectiveVisaId: string;
  submitting: boolean;
  onCountryChange: (id: string) => void;
  onVisaChange: (id: string) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const t = useTranslations("visaScholarships");
  return (
    <form onSubmit={p.onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="visa-country-select" className="text-sm font-medium text-foreground">{t("studentVisa.countryLabel")}</label>
        <Select value={p.countryId} onValueChange={p.onCountryChange}>
          <SelectTrigger id="visa-country-select"><SelectValue placeholder={t("studentVisa.countryPlaceholder")} /></SelectTrigger>
          <SelectContent>
            {p.countries.map((c) => <SelectItem key={c.id} value={c.id}><CountryLabel code={c.code} name={c.name} size="sm" /></SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="visa-type-select" className="text-sm font-medium text-foreground">{t("studentVisa.typeLabel")}</label>
        <Select value={p.effectiveVisaId} onValueChange={p.onVisaChange}>
          <SelectTrigger id="visa-type-select" data-testid="visa-type-select"><SelectValue placeholder={t("studentVisa.noAvailableTypes")} /></SelectTrigger>
          <SelectContent>
            {p.filteredTypes.map((v) => <SelectItem key={v.id} value={v.id}>{v.visaName || t(`visaTypes.${v.visaType}`, { defaultValue: v.visaType })}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={p.onCancel}>{t("actions.cancel")}</Button>
        <Button type="submit" disabled={p.submitting || !p.effectiveVisaId} data-testid="confirm-create-visa-file">
          <FilePlus2 className="size-4" aria-hidden="true" /><span>{t("studentVisa.createButton")}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

function useCreateVisaState(p: {
  studentId: string; defaultCountryId: string; existingVisaTypeIds: Set<string>;
  availableVisaTypes: VisaTypeOption[]; onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslations("visaScholarships");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [countryId, setCountryId] = React.useState(p.defaultCountryId);
  const [selectedVisaId, setSelectedVisaId] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const countries = React.useMemo(() => {
    const map = new Map<string, { id: string; code: string; name: string }>();
    for (const v of p.availableVisaTypes) if (!map.has(v.countryId)) map.set(v.countryId, { id: v.countryId, code: v.countryCode, name: v.countryName });
    return Array.from(map.values());
  }, [p.availableVisaTypes]);

  const filteredTypes = React.useMemo(
    () => p.availableVisaTypes.filter((v) => v.countryId === countryId && !p.existingVisaTypeIds.has(v.id)),
    [p.availableVisaTypes, countryId, p.existingVisaTypeIds],
  );
  const defaultVisa =
    filteredTypes.find((v) => v.visaType === "long_stay_student") ?? filteredTypes[0];
  const effectiveVisaId = filteredTypes.some((v) => v.id === selectedVisaId)
    ? selectedVisaId
    : defaultVisa?.id ?? "";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveVisaId) return;
    setSubmitting(true);
    const res = await createVisaFileAction({ studentId: p.studentId, visaTypeId: effectiveVisaId, locale });
    setSubmitting(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    p.onOpenChange(false);
    toast({ title: t("toasts.visaCreatedTitle"), tone: "success" });
    router.refresh();
  }

  return { countryId, setCountryId, countries, filteredTypes, effectiveVisaId, setSelectedVisaId, submitting, handleSubmit };
}

export function CreateVisaFileDialog(props: {
  open: boolean; studentId: string; defaultCountryId: string;
  existingVisaTypeIds: Set<string>; availableVisaTypes: VisaTypeOption[]; onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("visaScholarships");
  const st = useCreateVisaState(props);

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("studentVisa.dialogTitle")}</DialogTitle>
          <DialogDescription>{t("studentVisa.dialogDescription")}</DialogDescription>
        </DialogHeader>
        <VisaFileFormFields
          countryId={st.countryId}
          countries={st.countries}
          filteredTypes={st.filteredTypes}
          effectiveVisaId={st.effectiveVisaId}
          submitting={st.submitting}
          onCountryChange={st.setCountryId}
          onVisaChange={st.setSelectedVisaId}
          onCancel={() => props.onOpenChange(false)}
          onSubmit={(e) => void st.handleSubmit(e)}
        />
      </DialogContent>
    </Dialog>
  );
}
