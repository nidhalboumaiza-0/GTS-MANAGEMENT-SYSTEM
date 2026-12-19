"use client";

import * as React from "react";
import { Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { updateAgencySettingsAction } from "../matrix-actions";
import type { AgencySettings } from "../types";

function CatalogWebsiteCheckToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const t = useTranslations("config");
  return (
    <div className="space-y-1.5 rounded-control border border-border bg-surface-subtle p-3">
      <label htmlFor="setting-catalog-website-check" className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
        <input
          id="setting-catalog-website-check"
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 rounded border-border accent-primary"
        />
        <span>{t("settings.catalogWebsiteCheckLabel")}</span>
      </label>
      <p className="text-xs text-muted-foreground">{t("settings.catalogWebsiteCheckHint")}</p>
    </div>
  );
}

function SettingsFormFields(p: {
  summaryLanguage: AppLocale;
  passportMonths: string;
  retentionMonths: string;
  aiLimit: string;
  aiBudget: string;
  catalogWebsiteCheck: boolean;
  onSummaryLangChange: (v: AppLocale) => void;
  onPassportChange: (v: string) => void;
  onRetentionChange: (v: string) => void;
  onAiLimitChange: (v: string) => void;
  onAiBudgetChange: (v: string) => void;
  onCatalogWebsiteCheckChange: (v: boolean) => void;
}) {
  const t = useTranslations("config");
  const tLang = useTranslations("languageSwitcher.locales");
  return (
    <>
      <FormField id="setting-summary-lang" label={t("settings.summaryLanguageLabel")} hint={t("settings.summaryLanguageHint")}>
        <Select value={p.summaryLanguage} onValueChange={(v) => p.onSummaryLangChange(v as AppLocale)}>
          <SelectTrigger id="setting-summary-lang"><SelectValue placeholder={t("settings.summaryLanguagePlaceholder")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ar">{tLang("ar")}</SelectItem>
            <SelectItem value="fr">{tLang("fr")}</SelectItem>
            <SelectItem value="en">{tLang("en")}</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <FormField id="setting-passport-months" label={t("settings.passportWarningLabel")} hint={t("settings.passportWarningHint")} required>
        <Input id="setting-passport-months" type="number" dir="ltr" min={1} max={36} placeholder="6" value={p.passportMonths} onChange={(e) => p.onPassportChange(e.target.value)} required />
      </FormField>
      <FormField id="setting-retention-months" label={t("settings.emailRetentionLabel")} hint={t("settings.emailRetentionHint")} required>
        <Input id="setting-retention-months" type="number" dir="ltr" min={1} max={120} placeholder="12" value={p.retentionMonths} onChange={(e) => p.onRetentionChange(e.target.value)} required />
      </FormField>
      <FormField id="setting-ai-limit" label={t("settings.aiDailyLimitLabel")} hint={t("settings.aiDailyLimitHint")} required>
        <Input id="setting-ai-limit" type="number" dir="ltr" min={1} max={1000} placeholder="50" value={p.aiLimit} onChange={(e) => p.onAiLimitChange(e.target.value)} required />
      </FormField>
      <FormField id="setting-ai-budget" label={t("settings.aiMonthlyBudgetLabel")} hint={t("settings.aiMonthlyBudgetHint")} required>
        <Input id="setting-ai-budget" type="number" dir="ltr" step="0.5" min={0} max={10000} placeholder="25" value={p.aiBudget} onChange={(e) => p.onAiBudgetChange(e.target.value)} required />
      </FormField>
      <CatalogWebsiteCheckToggle checked={p.catalogWebsiteCheck} onChange={p.onCatalogWebsiteCheckChange} />
    </>
  );
}

export function SettingsConfigView({ initial }: { initial: AgencySettings }) {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [summaryLanguage, setSummaryLanguage] = React.useState<AppLocale>(initial.summaryLanguage);
  const [passportMonths, setPassportMonths] = React.useState(String(initial.passportExpiryWarningMonths));
  const [retentionMonths, setRetentionMonths] = React.useState(String(initial.emailRetentionMonths));
  const [aiLimit, setAiLimit] = React.useState(String(initial.aiDailyLimitPerUser));
  const [aiBudget, setAiBudget] = React.useState(String(initial.aiMonthlyBudgetUsd));
  const [catalogWebsiteCheck, setCatalogWebsiteCheck] = React.useState(initial.catalogWebsiteCheckEnabled);
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorKey(null);
    const res = await updateAgencySettingsAction({ summaryLanguage, passportExpiryWarningMonths: Number(passportMonths), emailRetentionMonths: Number(retentionMonths), aiDailyLimitPerUser: Number(aiLimit), aiMonthlyBudgetUsd: Number(aiBudget), catalogWebsiteCheckEnabled: catalogWebsiteCheck, locale });
    setSaving(false);
    if (res.errorKey) { setErrorKey(res.errorKey); return; }
    toast({ title: t("settings.toasts.savedTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.title")}</CardTitle>
        <CardDescription>{t("settings.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="max-w-xl space-y-4">
          <SettingsFormFields summaryLanguage={summaryLanguage} passportMonths={passportMonths} retentionMonths={retentionMonths} aiLimit={aiLimit} aiBudget={aiBudget} catalogWebsiteCheck={catalogWebsiteCheck} onSummaryLangChange={setSummaryLanguage} onPassportChange={setPassportMonths} onRetentionChange={setRetentionMonths} onAiLimitChange={setAiLimit} onAiBudgetChange={setAiBudget} onCatalogWebsiteCheckChange={setCatalogWebsiteCheck} />
          {errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`errors.${errorKey}`)}</p> : null}
          <Button type="submit" disabled={saving}>
            <Save className="size-4" aria-hidden="true" />
            <span>{saving ? t("actions.saving") : t("actions.save")}</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
