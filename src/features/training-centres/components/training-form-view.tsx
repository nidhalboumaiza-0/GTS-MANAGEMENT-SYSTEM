"use client";

import * as React from "react";
import { ArrowLeft, Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveTrainingCentreAction } from "../actions";
import { TRAINING_OWNERSHIP_VALUES, TRAINING_TRISTATE_VALUES } from "../helpers";
import type { TrainingProgrammeFormInput } from "../schemas";
import type { TrainingCentreDetail, TrainingRefOption } from "../types";
import { TrainingFormProgrammes } from "./training-form-programmes";

type TriBool = "yes" | "no" | "unknown";
type FormDraft = {
  name: string; nameEn: string; countryId: string; city: string; region: string;
  websiteUrl: string; contactEmail: string; phone: string; ownership: string;
  studentVisa: "yes" | "no" | "unclear"; acceptsNonEu: "yes" | "no" | "unclear";
  visaType: string; visaNotes: string; stateRecognised: TriBool; recognition: string;
  accommodationHelp: TriBool; minimumDiploma: string; entranceSelection: string;
  languageLevel: string; ageRequirement: string; notes: string; sourceUrlsText: string;
  lastCheckedOn: string; studyFieldIds: string[]; programmes: TrainingProgrammeFormInput[];
};

const toTriOpt = (val: boolean | null | undefined): TriBool => (val === true ? "yes" : val === false ? "no" : "unknown");

function buildEmptyDraft(countries: TrainingRefOption[]): FormDraft {
  return {
    name: "", nameEn: "", countryId: countries[0]?.id ?? "", city: "", region: "",
    websiteUrl: "", contactEmail: "", phone: "", ownership: "",
    studentVisa: "unclear", acceptsNonEu: "unclear", visaType: "", visaNotes: "",
    stateRecognised: "unknown", recognition: "", accommodationHelp: "unknown",
    minimumDiploma: "", entranceSelection: "", languageLevel: "", ageRequirement: "",
    notes: "", sourceUrlsText: "", lastCheckedOn: "", studyFieldIds: [], programmes: [],
  };
}

function mapProgrammeToDraft(p: TrainingCentreDetail["programmes"][number]): TrainingProgrammeFormInput {
  return {
    id: p.id, name: p.name, diplomaName: p.diplomaName ?? "", studyFieldId: p.studyFieldId ?? "",
    teachingLanguage: p.teachingLanguage ?? "", tuitionText: p.tuitionText ?? "",
    durationMonths: p.durationMonths ?? "", eqfLevel: p.eqfLevel ?? "",
    isApprenticeship: toTriOpt(p.isApprenticeship), intakeMonthsText: p.intakeMonths?.join(", ") ?? "",
    applicationDeadlineText: p.applicationDeadlineText ?? "",
  };
}

function buildInitialDraft(detail: TrainingCentreDetail | undefined, countries: TrainingRefOption[]): FormDraft {
  const empty = buildEmptyDraft(countries);
  if (!detail) return empty;
  const str = (v: string | null | undefined) => v ?? "";
  return {
    ...empty,
    name: detail.name, nameEn: str(detail.nameEn), countryId: detail.countryId,
    city: str(detail.city), region: str(detail.region), websiteUrl: str(detail.websiteUrl),
    contactEmail: str(detail.contactEmail), phone: str(detail.phone), ownership: str(detail.ownership),
    studentVisa: detail.studentVisa, acceptsNonEu: detail.acceptsNonEu,
    visaType: str(detail.visaType), visaNotes: str(detail.visaNotes),
    stateRecognised: toTriOpt(detail.stateRecognised), recognition: str(detail.recognition),
    accommodationHelp: toTriOpt(detail.accommodationHelp), minimumDiploma: str(detail.minimumDiploma),
    entranceSelection: str(detail.entranceSelection), languageLevel: str(detail.languageLevel),
    ageRequirement: str(detail.ageRequirement), notes: str(detail.notes),
    sourceUrlsText: detail.sourceUrls.join("\n"), lastCheckedOn: str(detail.lastCheckedOn),
    studyFieldIds: detail.fields.map((f) => f.id),
    programmes: detail.programmes.map(mapProgrammeToDraft),
  };
}

const TEXTAREA_CLS = "w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function IdentitySection({ draft, countries, set }: { draft: FormDraft; countries: TrainingRefOption[]; set: (p: Partial<FormDraft>) => void }) {
  const t = useTranslations("trainingCentres");
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">{t("form.identityHeading")}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="tc-name" label={t("form.namePlaceholder")}><Input id="tc-name" required value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder={t("form.namePlaceholder")} /></FormField>
        <FormField id="tc-name-en" label={t("form.nameEnPlaceholder")}><Input id="tc-name-en" value={draft.nameEn} onChange={(e) => set({ nameEn: e.target.value })} placeholder={t("form.nameEnPlaceholder")} /></FormField>
        <FormField id="tc-country" label={t("form.countryLabel")}>
          <Select value={draft.countryId} onValueChange={(countryId) => set({ countryId })}>
            <SelectTrigger id="tc-country"><SelectValue placeholder={t("form.countryLabel")} /></SelectTrigger>
            <SelectContent>{countries.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        <FormField id="tc-ownership" label={t("filters.ownershipLabel")}>
          <Select value={draft.ownership || "none"} onValueChange={(v) => set({ ownership: v === "none" ? "" : v })}>
            <SelectTrigger id="tc-ownership"><SelectValue placeholder={t("filters.allOwnership")} /></SelectTrigger>
            <SelectContent><SelectItem value="none">{t("form.unknownOption")}</SelectItem>{TRAINING_OWNERSHIP_VALUES.map((o) => <SelectItem key={o} value={o}>{t(`ownership.${o}`)}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        <FormField id="tc-city" label={t("form.cityPlaceholder")}><Input id="tc-city" value={draft.city} onChange={(e) => set({ city: e.target.value })} placeholder={t("form.cityPlaceholder")} /></FormField>
        <FormField id="tc-region" label={t("form.regionPlaceholder")}><Input id="tc-region" value={draft.region} onChange={(e) => set({ region: e.target.value })} placeholder={t("form.regionPlaceholder")} /></FormField>
        <FormField id="tc-website" label={t("form.websitePlaceholder")}><Input id="tc-website" value={draft.websiteUrl} onChange={(e) => set({ websiteUrl: e.target.value })} placeholder={t("form.websitePlaceholder")} dir="ltr" /></FormField>
        <FormField id="tc-email" label={t("form.emailPlaceholder")}><Input id="tc-email" type="email" value={draft.contactEmail} onChange={(e) => set({ contactEmail: e.target.value })} placeholder={t("form.emailPlaceholder")} dir="ltr" /></FormField>
        <FormField id="tc-phone" label={t("form.phonePlaceholder")}><Input id="tc-phone" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} placeholder={t("form.phonePlaceholder")} dir="ltr" /></FormField>
        <FormField id="tc-checked" label={t("form.checkedPlaceholder")}><Input id="tc-checked" value={draft.lastCheckedOn} onChange={(e) => set({ lastCheckedOn: e.target.value })} placeholder={t("form.checkedPlaceholder")} dir="ltr" /></FormField>
      </CardContent>
    </Card>
  );
}

function VisaAdmissionSection({ draft, set }: { draft: FormDraft; set: (p: Partial<FormDraft>) => void }) {
  const t = useTranslations("trainingCentres");
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">{t("detail.visaHeading")}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="tc-visa" label={t("filters.visaLabel")}>
          <Select value={draft.studentVisa} onValueChange={(v) => set({ studentVisa: v as FormDraft["studentVisa"] })}>
            <SelectTrigger id="tc-visa"><SelectValue placeholder={t("filters.visaLabel")} /></SelectTrigger>
            <SelectContent>{TRAINING_TRISTATE_VALUES.map((v) => <SelectItem key={v} value={v}>{t(`status.visa.${v}`)}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        <FormField id="tc-noneu" label={t("filters.nonEuLabel")}>
          <Select value={draft.acceptsNonEu} onValueChange={(v) => set({ acceptsNonEu: v as FormDraft["acceptsNonEu"] })}>
            <SelectTrigger id="tc-noneu"><SelectValue placeholder={t("filters.nonEuLabel")} /></SelectTrigger>
            <SelectContent>{TRAINING_TRISTATE_VALUES.map((v) => <SelectItem key={v} value={v}>{t(`status.nonEu.${v}`)}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        <FormField id="tc-visa-type" label={t("detail.visaType")}><Input id="tc-visa-type" value={draft.visaType} onChange={(e) => set({ visaType: e.target.value })} placeholder={t("form.visaTypePlaceholder")} /></FormField>
        <FormField id="tc-recognition" label={t("form.recognitionPlaceholder")}><Input id="tc-recognition" value={draft.recognition} onChange={(e) => set({ recognition: e.target.value })} placeholder={t("form.recognitionPlaceholder")} /></FormField>
        <FormField id="tc-recognised" label={t("detail.stateRecognised")}>
          <Select value={draft.stateRecognised} onValueChange={(v) => set({ stateRecognised: v as TriBool })}>
            <SelectTrigger id="tc-recognised"><SelectValue placeholder={t("detail.stateRecognised")} /></SelectTrigger>
            <SelectContent><SelectItem value="unknown">{t("form.unknownOption")}</SelectItem><SelectItem value="yes">{t("form.yesOption")}</SelectItem><SelectItem value="no">{t("form.noOption")}</SelectItem></SelectContent>
          </Select>
        </FormField>
        <FormField id="tc-accom" label={t("detail.accommodationHelp")}>
          <Select value={draft.accommodationHelp} onValueChange={(v) => set({ accommodationHelp: v as TriBool })}>
            <SelectTrigger id="tc-accom"><SelectValue placeholder={t("detail.accommodationHelp")} /></SelectTrigger>
            <SelectContent><SelectItem value="unknown">{t("form.unknownOption")}</SelectItem><SelectItem value="yes">{t("form.yesOption")}</SelectItem><SelectItem value="no">{t("form.noOption")}</SelectItem></SelectContent>
          </Select>
        </FormField>
        <FormField id="tc-min-diploma" label={t("detail.minimumDiploma")}><Input id="tc-min-diploma" value={draft.minimumDiploma} onChange={(e) => set({ minimumDiploma: e.target.value })} placeholder={t("form.minDiplomaPlaceholder")} /></FormField>
        <FormField id="tc-lang-level" label={t("detail.languageLevel")}><Input id="tc-lang-level" value={draft.languageLevel} onChange={(e) => set({ languageLevel: e.target.value })} placeholder={t("form.langLevelPlaceholder")} /></FormField>
        <FormField id="tc-age" label={t("detail.ageRequirement")}><Input id="tc-age" value={draft.ageRequirement} onChange={(e) => set({ ageRequirement: e.target.value })} placeholder={t("form.agePlaceholder")} /></FormField>
        <FormField id="tc-selection" label={t("detail.entranceSelection")}><Input id="tc-selection" value={draft.entranceSelection} onChange={(e) => set({ entranceSelection: e.target.value })} placeholder={t("form.selectionPlaceholder")} /></FormField>
        <div className="sm:col-span-2"><FormField id="tc-visa-notes" label={t("detail.visaNotes")}><textarea id="tc-visa-notes" rows={2} value={draft.visaNotes} onChange={(e) => set({ visaNotes: e.target.value })} placeholder={t("form.visaNotesPlaceholder")} className={TEXTAREA_CLS} /></FormField></div>
        <div className="sm:col-span-2"><FormField id="tc-notes" label={t("detail.notesHeading")}><textarea id="tc-notes" rows={2} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} placeholder={t("form.notesPlaceholder")} className={TEXTAREA_CLS} /></FormField></div>
        <div className="sm:col-span-2"><FormField id="tc-sources" label={t("detail.sourcesHeading")}><textarea id="tc-sources" rows={2} value={draft.sourceUrlsText} onChange={(e) => set({ sourceUrlsText: e.target.value })} placeholder={t("form.sourcesPlaceholder")} dir="ltr" className={TEXTAREA_CLS} /></FormField></div>
      </CardContent>
    </Card>
  );
}

export function TrainingCentreFormView({ detail, countries, fields }: { detail?: TrainingCentreDetail; countries: TrainingRefOption[]; fields: TrainingRefOption[] }) {
  const t = useTranslations("trainingCentres");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [draft, setDraft] = React.useState<FormDraft>(() => buildInitialDraft(detail, countries));
  const set = (patch: Partial<FormDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await saveTrainingCentreAction({
      ...draft, id: detail?.id, ownership: draft.ownership || undefined,
      teachingLanguages: detail?.teachingLanguages ?? [], locale,
    });
    setBusy(false);
    if (!res.ok || !res.id) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.saved"), tone: "success" });
    router.push(`/training-centres/${res.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      <div className="space-y-2">
        <Link href={detail ? `/training-centres/${detail.id}` : "/training-centres"} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToHome")}</span>
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t(detail ? "form.editTitle" : "form.newTitle")}</h1>
          <Button type="submit" disabled={busy}><Save className="size-4" aria-hidden="true" /><span>{busy ? t("form.saving") : t("form.save")}</span></Button>
        </div>
      </div>
      <IdentitySection draft={draft} countries={countries} set={set} />
      <VisaAdmissionSection draft={draft} set={set} />
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">{t("filters.domainLabel")}</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {fields.map((f) => {
            const active = draft.studyFieldIds.includes(f.id);
            return <Button key={f.id} type="button" size="sm" variant={active ? "default" : "outline"} onClick={() => set({ studyFieldIds: active ? draft.studyFieldIds.filter((id) => id !== f.id) : [...draft.studyFieldIds, f.id] })}>{f.name}</Button>;
          })}
        </CardContent>
      </Card>
      <TrainingFormProgrammes programmes={draft.programmes} fields={fields} onChange={(programmes) => set({ programmes })} />
    </form>
  );
}
