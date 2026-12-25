"use client";

import * as React from "react";
import { Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { updateAgencySettingsAction } from "../matrix-actions";
import type { AgencySettings } from "../types";

interface ChatSettingsState {
  dailyLimit: string;
  maxAnswerTokens: string;
  maxDraftTokens: string;
  memoryLimitTokens: string;
}

function ChatSettingsFields({ values, onChange }: { values: ChatSettingsState; onChange: (patch: Partial<ChatSettingsState>) => void }) {
  const t = useTranslations("config.settings");
  return (
    <div className="space-y-4 rounded-control border border-border bg-surface-subtle p-4">
      <h3 className="text-sm font-semibold text-foreground">{t("aiChatSectionTitle")}</h3>
      <FormField id="setting-chat-daily-limit" label={t("aiChatDailyLimitLabel")} hint={t("aiChatDailyLimitHint")} required>
        <Input id="setting-chat-daily-limit" type="number" dir="ltr" min={1} max={500} placeholder="60" value={values.dailyLimit} onChange={(e) => onChange({ dailyLimit: e.target.value })} required />
      </FormField>
      <FormField id="setting-chat-answer-tokens" label={t("aiChatMaxAnswerTokensLabel")} hint={t("aiChatMaxAnswerTokensHint")} required>
        <Input id="setting-chat-answer-tokens" type="number" dir="ltr" min={200} max={4000} placeholder="800" value={values.maxAnswerTokens} onChange={(e) => onChange({ maxAnswerTokens: e.target.value })} required />
      </FormField>
      <FormField id="setting-chat-draft-tokens" label={t("aiChatMaxDraftTokensLabel")} hint={t("aiChatMaxDraftTokensHint")} required>
        <Input id="setting-chat-draft-tokens" type="number" dir="ltr" min={300} max={6000} placeholder="1500" value={values.maxDraftTokens} onChange={(e) => onChange({ maxDraftTokens: e.target.value })} required />
      </FormField>
      <FormField id="setting-chat-memory-tokens" label={t("aiChatMemoryLimitTokensLabel")} hint={t("aiChatMemoryLimitTokensHint")} required>
        <Input id="setting-chat-memory-tokens" type="number" dir="ltr" min={8000} max={120000} placeholder="30000" value={values.memoryLimitTokens} onChange={(e) => onChange({ memoryLimitTokens: e.target.value })} required />
      </FormField>
    </div>
  );
}

function CatalogWebsiteCheckToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const t = useTranslations("config");
  return (
    <div className="space-y-1.5 rounded-control border border-border bg-surface-subtle p-3">
      <label htmlFor="setting-catalog-website-check" className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
        <input id="setting-catalog-website-check" type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 rounded border-border accent-primary" />
        <span>{t("settings.catalogWebsiteCheckLabel")}</span>
      </label>
      <p className="text-xs text-muted-foreground">{t("settings.catalogWebsiteCheckHint")}</p>
    </div>
  );
}

function SettingsFormFields(p: {
  summaryLanguage: AppLocale; passportMonths: string; retentionMonths: string; syncStartDays: string;
  aiLimit: string; aiBudget: string; chat: ChatSettingsState; catalogWebsiteCheck: boolean;
  onSummaryLangChange: (v: AppLocale) => void; onPassportChange: (v: string) => void;
  onRetentionChange: (v: string) => void; onSyncStartDaysChange: (v: string) => void; onAiLimitChange: (v: string) => void;
  onAiBudgetChange: (v: string) => void; onChatChange: (patch: Partial<ChatSettingsState>) => void;
  onCatalogWebsiteCheckChange: (v: boolean) => void;
}) {
  const t = useTranslations("config");
  const tLang = useTranslations("languageSwitcher.locales");
  return (
    <>
      <FormField id="setting-summary-lang" label={t("settings.summaryLanguageLabel")} hint={t("settings.summaryLanguageHint")}>
        <Select value={p.summaryLanguage} onValueChange={(v) => p.onSummaryLangChange(v as AppLocale)}>
          <SelectTrigger id="setting-summary-lang"><SelectValue placeholder={t("settings.summaryLanguagePlaceholder")} /></SelectTrigger>
          <SelectContent><SelectItem value="ar">{tLang("ar")}</SelectItem><SelectItem value="fr">{tLang("fr")}</SelectItem><SelectItem value="en">{tLang("en")}</SelectItem></SelectContent>
        </Select>
      </FormField>
      <FormField id="setting-passport-months" label={t("settings.passportWarningLabel")} hint={t("settings.passportWarningHint")} required>
        <Input id="setting-passport-months" type="number" dir="ltr" min={1} max={36} placeholder="6" value={p.passportMonths} onChange={(e) => p.onPassportChange(e.target.value)} required />
      </FormField>
      <FormField id="setting-retention-months" label={t("settings.emailRetentionLabel")} hint={t("settings.emailRetentionHint")} required>
        <Input id="setting-retention-months" type="number" dir="ltr" min={1} max={120} placeholder="12" value={p.retentionMonths} onChange={(e) => p.onRetentionChange(e.target.value)} required />
      </FormField>
      <FormField id="setting-sync-start-days" label={t("settings.emailSyncStartDaysLabel")} hint={t("settings.emailSyncStartDaysHint")} required>
        <Input id="setting-sync-start-days" type="number" dir="ltr" min={1} max={365} placeholder="30" value={p.syncStartDays} onChange={(e) => p.onSyncStartDaysChange(e.target.value)} required />
      </FormField>
      <FormField id="setting-ai-limit" label={t("settings.aiDailyLimitLabel")} hint={t("settings.aiDailyLimitHint")} required>
        <Input id="setting-ai-limit" type="number" dir="ltr" min={1} max={1000} placeholder="50" value={p.aiLimit} onChange={(e) => p.onAiLimitChange(e.target.value)} required />
      </FormField>
      <FormField id="setting-ai-budget" label={t("settings.aiMonthlyBudgetLabel")} hint={t("settings.aiMonthlyBudgetHint")} required>
        <Input id="setting-ai-budget" type="number" dir="ltr" step="0.5" min={0} max={10000} placeholder="10" value={p.aiBudget} onChange={(e) => p.onAiBudgetChange(e.target.value)} required />
      </FormField>
      <ChatSettingsFields values={p.chat} onChange={p.onChatChange} />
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
  const [syncStartDays, setSyncStartDays] = React.useState(String(initial.emailSyncStartDays));
  const [aiLimit, setAiLimit] = React.useState(String(initial.aiDailyLimitPerUser));
  const [aiBudget, setAiBudget] = React.useState(String(initial.aiMonthlyBudgetUsd));
  const [chat, setChat] = React.useState<ChatSettingsState>({
    dailyLimit: String(initial.aiChatDailyLimitPerUser),
    maxAnswerTokens: String(initial.aiChatMaxAnswerTokens),
    maxDraftTokens: String(initial.aiChatMaxDraftTokens),
    memoryLimitTokens: String(initial.aiChatMemoryLimitTokens),
  });
  const [catalogWebsiteCheck, setCatalogWebsiteCheck] = React.useState(initial.catalogWebsiteCheckEnabled);
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setErrorKey(null);
    const res = await updateAgencySettingsAction({
      summaryLanguage, passportExpiryWarningMonths: Number(passportMonths), emailRetentionMonths: Number(retentionMonths),
      emailSyncStartDays: Number(syncStartDays),
      aiDailyLimitPerUser: Number(aiLimit), aiMonthlyBudgetUsd: Number(aiBudget),
      aiChatDailyLimitPerUser: Number(chat.dailyLimit), aiChatMaxAnswerTokens: Number(chat.maxAnswerTokens),
      aiChatMaxDraftTokens: Number(chat.maxDraftTokens), aiChatMemoryLimitTokens: Number(chat.memoryLimitTokens),
      catalogWebsiteCheckEnabled: catalogWebsiteCheck, locale,
    });
    setSaving(false);
    if (res.errorKey) { setErrorKey(res.errorKey); return; }
    toast({ title: t("settings.toasts.savedTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <Card>
      <CardHeader><CardTitle>{t("settings.title")}</CardTitle><CardDescription>{t("settings.description")}</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="max-w-xl space-y-4">
          <SettingsFormFields summaryLanguage={summaryLanguage} passportMonths={passportMonths} retentionMonths={retentionMonths} syncStartDays={syncStartDays} aiLimit={aiLimit} aiBudget={aiBudget} chat={chat} catalogWebsiteCheck={catalogWebsiteCheck} onSummaryLangChange={setSummaryLanguage} onPassportChange={setPassportMonths} onRetentionChange={setRetentionMonths} onSyncStartDaysChange={setSyncStartDays} onAiLimitChange={setAiLimit} onAiBudgetChange={setAiBudget} onChatChange={(patch) => setChat((prev) => ({ ...prev, ...patch }))} onCatalogWebsiteCheckChange={setCatalogWebsiteCheck} />
          {errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`errors.${errorKey}`)}</p> : null}
          <Button type="submit" disabled={saving}><Save className="size-4" aria-hidden="true" /><span>{saving ? t("actions.saving") : t("actions.save")}</span></Button>
        </form>
      </CardContent>
    </Card>
  );
}
