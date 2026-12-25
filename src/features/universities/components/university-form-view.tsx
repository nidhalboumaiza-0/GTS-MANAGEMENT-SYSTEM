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
import { checkUniversityDuplicatesAction } from "../ai-actions";
import { TEACHING_LANGUAGES } from "../importer";
import type {
  UniversityCountryOption,
  UniversityDetail,
  UniversityFieldOption,
  UniversityKind,
  UniversityLevelOption,
} from "../types";
import { DuplicateWarningBanner, FillFromTextPanel } from "./fill-from-text-panel";
import {
  buildInitialFormState,
  CheckboxPillGrid,
  toggleInList,
  type UniversityFormState,
} from "./university-form-helpers";

function UniversityContactFields({
  form,
  onPatch,
}: {
  form: UniversityFormState;
  onPatch: (patch: Partial<UniversityFormState>) => void;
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
  form: UniversityFormState; countries: UniversityCountryOption[]; onPatch: (patch: Partial<UniversityFormState>) => void;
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

function UniversityNotesTextareas({ form, onPatch }: { form: UniversityFormState; onPatch: (patch: Partial<UniversityFormState>) => void }) {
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

function useUniversityForm(initial: UniversityDetail | undefined, countries: UniversityCountryOption[], defaultCountryCode?: string, defaultDomain?: string, defaultEmail?: string) {
  const t = useTranslations("universities");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const dupRef = React.useRef<HTMLDivElement>(null);
  const [form, setForm] = React.useState<UniversityFormState>(() => buildInitialFormState(initial, countries, defaultCountryCode, defaultDomain, defaultEmail));
  const [pending, setPending] = React.useState(false);
  const [duplicates, setDuplicates] = React.useState<Array<{ id: string; name: string; reason: "same_domain" | "similar_name" }>>([]);
  const [allowDup, setAllowDup] = React.useState(false);

  React.useEffect(() => { if (duplicates.length > 0) dupRef.current?.focus(); }, [duplicates]);

  const patch = (next: Partial<UniversityFormState>) => { setForm((prev) => ({ ...prev, ...next })); setAllowDup(false); };
  const persistUniversity = async () => {
    setPending(true);
    const res = await saveUniversityAction({ universityId: initial?.id, ...form, acceptsTunisian: true, locale });
    setPending(false);
    if (!res.ok || !res.universityId) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t(initial ? "toasts.updatedTitle" : "toasts.createdTitle"), tone: "success" });
    router.push(`/universities/${res.universityId}`);
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowDup && form.name.trim().length >= 2) {
      const check = await checkUniversityDuplicatesAction({ name: form.name, countryId: form.countryId || null, websiteUrl: form.websiteUrl || null, contactEmail: form.contactEmail || null, excludeId: initial?.id ?? null, locale });
      if (check.duplicates.length > 0) { setDuplicates(check.duplicates); return; }
    }
    setDuplicates([]);
    await persistUniversity();
  };
  const proceedAnyway = () => { setAllowDup(true); setDuplicates([]); void persistUniversity(); };
  return { form, pending, duplicates, dupRef, patch, handleSubmit, proceedAnyway };
}

export function UniversityFormView({
  initial, countries, levels, fields, defaultCountryCode, defaultDomain, initialEmailText, initialEmailSender, initialEmailSenderName,
}: {
  initial?: UniversityDetail; countries: UniversityCountryOption[]; levels: UniversityLevelOption[]; fields: UniversityFieldOption[];
  defaultCountryCode?: string; defaultDomain?: string; initialEmailText?: string; initialEmailSender?: string | null; initialEmailSenderName?: string | null;
}) {
  const t = useTranslations("universities");
  const { form, pending, duplicates, dupRef, patch, handleSubmit, proceedAnyway } = useUniversityForm(initial, countries, defaultCountryCode, defaultDomain, initialEmailSender ?? undefined);
  const countryLabel = countries.find((c) => c.id === form.countryId)?.name ?? "";
  const feeLabel = form.defaultFeeAmount !== null ? `${form.defaultFeeAmount / (form.feeCurrency === "TND" ? 1000 : 100)} ${form.feeCurrency ?? "EUR"}` : "";

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href={initial ? `/universities/${initial.id}` : "/universities"}><ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToExplorer")}</span></Link>
      </Button>
      <FillFromTextPanel
        initialText={initialEmailText}
        initialEmailSender={initialEmailSender}
        initialEmailSenderName={initialEmailSenderName}
        currentValues={{ name: form.name, city: form.city, websiteUrl: form.websiteUrl, applicationUrl: form.applicationUrl, howToApply: form.howToApply, languageRequirement: form.languageRequirement, countryLabel, feeLabel }}
        onApplyField={(key, val) => patch({ [key]: val })}
        onApplyCountry={(countryId) => patch({ countryId })}
        onApplyFee={(defaultFeeAmount, feeCurrency) => patch({ defaultFeeAmount, feeCurrency })}
        onApplyRelations={(rel) => patch({
          levelIds: Array.from(new Set([...form.levelIds, ...rel.levelIds])),
          studyFieldIds: Array.from(new Set([...form.studyFieldIds, ...rel.studyFieldIds])),
          requiredDocumentsList: rel.requiredDocuments,
          draftPrograms: rel.programs.map((pr) => ({ name: pr.name, level: pr.level })),
        })}
      />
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
          <DuplicateWarningBanner bannerRef={dupRef} duplicates={duplicates} onProceed={proceedAnyway} />
          <Button type="submit" disabled={pending || form.name.trim().length < 2 || !form.countryId}><Save className="size-4" aria-hidden="true" /><span>{pending ? t("form.saving") : t("form.save")}</span></Button>
        </CardContent>
      </Card>
    </form>
  );
}
