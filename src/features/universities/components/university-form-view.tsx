"use client";

import * as React from "react";
import { ArrowLeft, Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { CountryFlag } from "@/components/ui/country-flag";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveUniversityAction } from "../actions";
import { TEACHING_LANGUAGES, type TeachingLanguage } from "../importer";
import type {
  UniversityCountryOption,
  UniversityDetail,
  UniversityFieldOption,
  UniversityKind,
  UniversityLevelOption,
} from "../types";

function toggleInList<T>(list: T[], val: T): T[] {
  return list.includes(val) ? list.filter((x) => x !== val) : [...list, val];
}

function CheckboxPillGrid<T extends string>({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: Array<{ value: T; label: string }>;
  selected: T[];
  onToggle: (val: T) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <label key={opt.value} className="inline-flex min-h-touch cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-3 py-1.5 text-sm text-foreground sm:min-h-control-sm">
            <input type="checkbox" checked={selected.includes(opt.value)} onChange={() => onToggle(opt.value)} className="size-4 accent-primary" />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

interface FormState {
  kind: UniversityKind;
  name: string;
  countryId: string;
  city: string;
  region: string;
  websiteUrl: string;
  applicationUrl: string;
  contactEmail: string;
  phone: string;
  offersDoctorate: boolean;
  teachingLanguages: TeachingLanguage[];
  levelIds: string[];
  studyFieldIds: string[];
  howToApply: string;
  languageRequirement: string;
  notes: string;
}

function strOrEmpty(v: string | null | undefined): string {
  return v ?? "";
}

function buildInitialFormState(
  initial: UniversityDetail | undefined,
  countries: UniversityCountryOption[],
  defaultCountryCode: string | undefined,
): FormState {
  const defaultCountry = countries.find((c) => c.code === defaultCountryCode)?.id ?? countries[0]?.id ?? "";
  if (!initial) {
    return {
      kind: "university", name: "", countryId: defaultCountry, city: "", region: "",
      websiteUrl: "", applicationUrl: "", contactEmail: "", phone: "", offersDoctorate: false,
      teachingLanguages: [], levelIds: [], studyFieldIds: [], howToApply: "", languageRequirement: "", notes: "",
    };
  }
  return {
    kind: initial.kind, name: initial.name, countryId: initial.countryId,
    city: strOrEmpty(initial.city), region: strOrEmpty(initial.region),
    websiteUrl: strOrEmpty(initial.websiteUrl), applicationUrl: strOrEmpty(initial.applicationUrl),
    contactEmail: strOrEmpty(initial.contactEmail), phone: strOrEmpty(initial.phone),
    offersDoctorate: initial.offersDoctorate, teachingLanguages: initial.teachingLanguages,
    levelIds: initial.levels.map((l) => l.id), studyFieldIds: initial.fields.map((f) => f.id),
    howToApply: strOrEmpty(initial.howToApply), languageRequirement: strOrEmpty(initial.languageRequirement),
    notes: strOrEmpty(initial.notes),
  };
}

function UniversityContactFields({
  form,
  onPatch,
}: {
  form: FormState;
  onPatch: (patch: Partial<FormState>) => void;
}) {
  const t = useTranslations("universities");
  return (
    <>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("form.cityLabel")}</label>
        <Input value={form.city} onChange={(e) => onPatch({ city: e.target.value })} placeholder={t("form.cityPlaceholder")} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("form.regionLabel")}</label>
        <Input value={form.region} onChange={(e) => onPatch({ region: e.target.value })} placeholder={t("form.regionPlaceholder")} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("form.websiteLabel")}</label>
        <Input type="url" dir="ltr" value={form.websiteUrl} onChange={(e) => onPatch({ websiteUrl: e.target.value })} placeholder={t("form.websitePlaceholder")} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("form.applicationUrlLabel")}</label>
        <Input type="url" dir="ltr" value={form.applicationUrl} onChange={(e) => onPatch({ applicationUrl: e.target.value })} placeholder={t("form.applicationUrlPlaceholder")} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("form.emailLabel")}</label>
        <Input type="email" dir="ltr" value={form.contactEmail} onChange={(e) => onPatch({ contactEmail: e.target.value })} placeholder={t("form.emailPlaceholder")} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("form.phoneLabel")}</label>
        <Input dir="ltr" value={form.phone} onChange={(e) => onPatch({ phone: e.target.value })} placeholder={t("form.phonePlaceholder")} />
      </div>
    </>
  );
}

function UniversityIdentityInputs({
  form, countries, onPatch,
}: {
  form: FormState; countries: UniversityCountryOption[]; onPatch: (patch: Partial<FormState>) => void;
}) {
  const t = useTranslations("universities");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("form.kindLabel")}</label>
        <Select value={form.kind} onValueChange={(v) => onPatch({ kind: v as UniversityKind })}>
          <SelectTrigger><SelectValue placeholder={t("form.kindPlaceholder")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="university">{t("kinds.university")}</SelectItem>
            <SelectItem value="school">{t("kinds.school")}</SelectItem>
            <SelectItem value="platform">{t("kinds.platform")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">{t("form.countryLabel")}</label>
        <Combobox
          value={form.countryId}
          onValueChange={(v) => onPatch({ countryId: v })}
          placeholder={t("form.countryPlaceholder")}
          searchPlaceholder={t("form.searchCountryPlaceholder")}
          options={countries.map((c) => ({ value: c.id, label: c.name, icon: <CountryFlag code={c.code} size="sm" /> }))}
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <label className="text-sm font-medium text-foreground">{t("form.nameLabel")}</label>
        <Input required placeholder={t("form.namePlaceholder")} value={form.name} onChange={(e) => onPatch({ name: e.target.value })} />
      </div>
      <UniversityContactFields form={form} onPatch={onPatch} />
    </div>
  );
}

function UniversityNotesTextareas({ form, onPatch }: { form: FormState; onPatch: (patch: Partial<FormState>) => void }) {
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

export function UniversityFormView({
  initial, countries, levels, fields, defaultCountryCode,
}: {
  initial?: UniversityDetail; countries: UniversityCountryOption[]; levels: UniversityLevelOption[]; fields: UniversityFieldOption[]; defaultCountryCode?: string;
}) {
  const t = useTranslations("universities");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = React.useState<FormState>(() => buildInitialFormState(initial, countries, defaultCountryCode));
  const [pending, setPending] = React.useState(false);

  const patch = (next: Partial<FormState>) => setForm((prev) => ({ ...prev, ...next }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const res = await saveUniversityAction({ universityId: initial?.id, ...form, acceptsTunisian: true, locale });
    setPending(false);
    if (!res.ok || !res.universityId) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t(initial ? "toasts.updatedTitle" : "toasts.createdTitle"), tone: "success" });
    router.push(`/universities/${res.universityId}`);
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href={initial ? `/universities/${initial.id}` : "/universities"}><ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToExplorer")}</span></Link>
      </Button>
      <Card>
        <CardHeader><CardTitle>{t(initial ? "form.editTitle" : "form.createTitle")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <UniversityIdentityInputs form={form} countries={countries} onPatch={patch} />
          <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 text-sm text-foreground sm:min-h-0">
            <input type="checkbox" checked={form.offersDoctorate} onChange={(e) => patch({ offersDoctorate: e.target.checked })} className="size-4 accent-primary" />
            <span>{t("form.offersDoctorate")}</span>
          </label>
          <CheckboxPillGrid title={t("form.levelsLabel")} options={levels.map((l) => ({ value: l.id, label: l.name }))} selected={form.levelIds} onToggle={(id) => patch({ levelIds: toggleInList(form.levelIds, id) })} />
          <CheckboxPillGrid title={t("form.teachingLanguagesLabel")} options={TEACHING_LANGUAGES.map((l) => ({ value: l, label: t(`languages.${l}`) }))} selected={form.teachingLanguages} onToggle={(l) => patch({ teachingLanguages: toggleInList(form.teachingLanguages, l) })} />
          <CheckboxPillGrid title={t("form.fieldsLabel")} options={fields.map((f) => ({ value: f.id, label: f.name }))} selected={form.studyFieldIds} onToggle={(id) => patch({ studyFieldIds: toggleInList(form.studyFieldIds, id) })} />
          <UniversityNotesTextareas form={form} onPatch={patch} />
          <Button type="submit" disabled={pending || form.name.trim().length < 2}><Save className="size-4" aria-hidden="true" /><span>{pending ? t("form.saving") : t("form.save")}</span></Button>
        </CardContent>
      </Card>
    </form>
  );
}
