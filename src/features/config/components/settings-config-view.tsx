"use client";

import * as React from "react";
import { Inbox, Save, SlidersHorizontal, Sparkles, Wallet } from "lucide-react";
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
import { StudentPortalSettingsSection, type PortalSettingsState } from "./student-portal-settings-section";

interface ChatSettingsState {
  dailyLimit: string;
  maxAnswerTokens: string;
  maxDraftTokens: string;
  memoryLimitTokens: string;
}

function SettingsSectionCard(p: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-3 border-b border-border/70 pb-4">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary" aria-hidden="true">
          {p.icon}
        </span>
        <div className="min-w-0 space-y-0.5">
          <CardTitle className="text-base">{p.title}</CardTitle>
          <CardDescription>{p.description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2">{p.children}</CardContent>
    </Card>
  );
}

function useSettingsState(initial: AgencySettings) {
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
  const [portal, setPortal] = React.useState<PortalSettingsState>({
    enabled: initial.studentPortalEnabled,
    allowFiles: initial.studentPortalAllowFiles,
    allowPayments: initial.studentPortalAllowPayments,
    contactText: initial.studentPortalContactText,
  });
  return {
    summaryLanguage, setSummaryLanguage, passportMonths, setPassportMonths,
    retentionMonths, setRetentionMonths, syncStartDays, setSyncStartDays,
    aiLimit, setAiLimit, aiBudget, setAiBudget, chat, setChat,
    catalogWebsiteCheck, setCatalogWebsiteCheck, portal, setPortal,
  };
}

function SettingsFormSections({ s }: { s: ReturnType<typeof useSettingsState> }) {
  const t = useTranslations("config");
  const tLang = useTranslations("languageSwitcher.locales");
  return (
    <>
      <SettingsSectionCard icon={<SlidersHorizontal className="size-4" />} title={t("settings.sections.generalTitle")} description={t("settings.sections.generalDesc")}>
        <FormField id="setting-summary-lang" label={t("settings.summaryLanguageLabel")} hint={t("settings.summaryLanguageHint")}>
          <Select value={s.summaryLanguage} onValueChange={(v) => s.setSummaryLanguage(v as AppLocale)}>
            <SelectTrigger id="setting-summary-lang"><SelectValue placeholder={t("settings.summaryLanguagePlaceholder")} /></SelectTrigger>
            <SelectContent><SelectItem value="ar">{tLang("ar")}</SelectItem><SelectItem value="fr">{tLang("fr")}</SelectItem><SelectItem value="en">{tLang("en")}</SelectItem></SelectContent>
          </Select>
        </FormField>
        <FormField id="setting-passport-months" label={t("settings.passportWarningLabel")} hint={t("settings.passportWarningHint")} required>
          <Input id="setting-passport-months" type="number" dir="ltr" min={1} max={36} placeholder="6" value={s.passportMonths} onChange={(e) => s.setPassportMonths(e.target.value)} required />
        </FormField>
      </SettingsSectionCard>
      <SettingsSectionCard icon={<Inbox className="size-4" />} title={t("settings.sections.inboxTitle")} description={t("settings.sections.inboxDesc")}>
        <FormField id="setting-retention-months" label={t("settings.emailRetentionLabel")} hint={t("settings.emailRetentionHint")} required>
          <Input id="setting-retention-months" type="number" dir="ltr" min={1} max={120} placeholder="12" value={s.retentionMonths} onChange={(e) => s.setRetentionMonths(e.target.value)} required />
        </FormField>
        <FormField id="setting-sync-start-days" label={t("settings.emailSyncStartDaysLabel")} hint={t("settings.emailSyncStartDaysHint")} required>
          <Input id="setting-sync-start-days" type="number" dir="ltr" min={1} max={365} placeholder="30" value={s.syncStartDays} onChange={(e) => s.setSyncStartDays(e.target.value)} required />
        </FormField>
      </SettingsSectionCard>
      <SettingsSectionCard icon={<Wallet className="size-4" />} title={t("settings.sections.aiBudgetTitle")} description={t("settings.sections.aiBudgetDesc")}>
        <FormField id="setting-ai-limit" label={t("settings.aiDailyLimitLabel")} hint={t("settings.aiDailyLimitHint")} required>
          <Input id="setting-ai-limit" type="number" dir="ltr" min={1} max={1000} placeholder="50" value={s.aiLimit} onChange={(e) => s.setAiLimit(e.target.value)} required />
        </FormField>
        <FormField id="setting-ai-budget" label={t("settings.aiMonthlyBudgetLabel")} hint={t("settings.aiMonthlyBudgetHint")} required>
          <Input id="setting-ai-budget" type="number" dir="ltr" step="0.5" min={0} max={10000} placeholder="10" value={s.aiBudget} onChange={(e) => s.setAiBudget(e.target.value)} required />
        </FormField>
      </SettingsSectionCard>
      <AssistantCatalogSection s={s} />
      <StudentPortalSettingsSection portal={s.portal} onChange={s.setPortal} />
    </>
  );
}

function AssistantCatalogSection({ s }: { s: ReturnType<typeof useSettingsState> }) {
  const t = useTranslations("config");
  return (
    <SettingsSectionCard icon={<Sparkles className="size-4" />} title={t("settings.sections.assistantTitle")} description={t("settings.sections.assistantDesc")}>
      <FormField id="setting-chat-daily-limit" label={t("settings.aiChatDailyLimitLabel")} hint={t("settings.aiChatDailyLimitHint")} required>
        <Input id="setting-chat-daily-limit" type="number" dir="ltr" min={1} max={500} placeholder="60" value={s.chat.dailyLimit} onChange={(e) => s.setChat((prev) => ({ ...prev, dailyLimit: e.target.value }))} required />
      </FormField>
      <FormField id="setting-chat-memory-tokens" label={t("settings.aiChatMemoryLimitTokensLabel")} hint={t("settings.aiChatMemoryLimitTokensHint")} required>
        <Input id="setting-chat-memory-tokens" type="number" dir="ltr" min={8000} max={120000} placeholder="30000" value={s.chat.memoryLimitTokens} onChange={(e) => s.setChat((prev) => ({ ...prev, memoryLimitTokens: e.target.value }))} required />
      </FormField>
      <FormField id="setting-chat-answer-tokens" label={t("settings.aiChatMaxAnswerTokensLabel")} hint={t("settings.aiChatMaxAnswerTokensHint")} required>
        <Input id="setting-chat-answer-tokens" type="number" dir="ltr" min={200} max={4000} placeholder="800" value={s.chat.maxAnswerTokens} onChange={(e) => s.setChat((prev) => ({ ...prev, maxAnswerTokens: e.target.value }))} required />
      </FormField>
      <FormField id="setting-chat-draft-tokens" label={t("settings.aiChatMaxDraftTokensLabel")} hint={t("settings.aiChatMaxDraftTokensHint")} required>
        <Input id="setting-chat-draft-tokens" type="number" dir="ltr" min={300} max={6000} placeholder="1500" value={s.chat.maxDraftTokens} onChange={(e) => s.setChat((prev) => ({ ...prev, maxDraftTokens: e.target.value }))} required />
      </FormField>
      <div className="space-y-1.5 rounded-control border border-border bg-surface-subtle/60 p-3.5 sm:col-span-2">
        <label htmlFor="setting-catalog-website-check" className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
          <input id="setting-catalog-website-check" type="checkbox" checked={s.catalogWebsiteCheck} onChange={(e) => s.setCatalogWebsiteCheck(e.target.checked)} className="size-4 rounded border-border accent-primary" />
          <span>{t("settings.catalogWebsiteCheckLabel")}</span>
        </label>
        <p className="text-xs text-muted-foreground">{t("settings.catalogWebsiteCheckHint")}</p>
      </div>
    </SettingsSectionCard>
  );
}

export function SettingsConfigView({ initial }: { initial: AgencySettings }) {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const s = useSettingsState(initial);
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setErrorKey(null);
    const res = await updateAgencySettingsAction({
      summaryLanguage: s.summaryLanguage, passportExpiryWarningMonths: Number(s.passportMonths), emailRetentionMonths: Number(s.retentionMonths),
      emailSyncStartDays: Number(s.syncStartDays), aiDailyLimitPerUser: Number(s.aiLimit), aiMonthlyBudgetUsd: Number(s.aiBudget),
      aiChatDailyLimitPerUser: Number(s.chat.dailyLimit), aiChatMaxAnswerTokens: Number(s.chat.maxAnswerTokens),
      aiChatMaxDraftTokens: Number(s.chat.maxDraftTokens), aiChatMemoryLimitTokens: Number(s.chat.memoryLimitTokens),
      catalogWebsiteCheckEnabled: s.catalogWebsiteCheck,
      studentPortalEnabled: s.portal.enabled,
      studentPortalAllowFiles: s.portal.allowFiles,
      studentPortalAllowPayments: s.portal.allowPayments,
      studentPortalContactText: s.portal.contactText,
      locale,
    });
    setSaving(false);
    if (res.errorKey) { setErrorKey(res.errorKey); return; }
    toast({ title: t("settings.toasts.savedTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <SettingsFormSections s={s} />
      {errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`errors.${errorKey}`)}</p> : null}
      <div className="flex justify-start"><Button type="submit" disabled={saving}><Save className="size-4" aria-hidden="true" /><span>{saving ? t("actions.saving") : t("actions.save")}</span></Button></div>
    </form>
  );
}
