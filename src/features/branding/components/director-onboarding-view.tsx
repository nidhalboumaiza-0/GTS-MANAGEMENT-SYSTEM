"use client";

import * as React from "react";
import { ArrowRight, Building2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { completeDirectorOnboardingAction } from "../actions";
import { BrandColorPicker } from "./brand-color-picker";

function OnboardingFields(p: {
  directorFullName: string; setDirectorFullName: (v: string) => void;
  agencyName: string; setAgencyName: (v: string) => void;
  saasName: string; setSaasName: (v: string) => void;
  primaryColor: string; setPrimaryColor: (v: string) => void;
}) {
  const t = useTranslations("branding.onboarding");
  const tB = useTranslations("branding");
  return (
    <>
      <FormField id="onb-director-name" label={t("directorNameLabel")} required>
        <Input id="onb-director-name" value={p.directorFullName} onChange={(e) => p.setDirectorFullName(e.target.value)} placeholder={t("directorNamePlaceholder")} required />
      </FormField>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="onb-agency-name" label={tB("agencyNameLabel")} hint={tB("agencyNameHint")} required>
          <Input id="onb-agency-name" value={p.agencyName} onChange={(e) => p.setAgencyName(e.target.value)} placeholder={tB("agencyNamePlaceholder")} required />
        </FormField>
        <FormField id="onb-saas-name" label={tB("saasNameLabel")} hint={tB("saasNameHint")} required>
          <Input id="onb-saas-name" value={p.saasName} onChange={(e) => p.setSaasName(e.target.value)} placeholder={tB("saasNamePlaceholder")} required />
        </FormField>
      </div>
      <div className="space-y-2"><p className="text-sm font-medium text-foreground">{tB("colors.title")}</p><BrandColorPicker value={p.primaryColor} onChange={p.setPrimaryColor} /></div>
    </>
  );
}

export function DirectorOnboardingView(p: { initialAgencyName: string; initialSaasName: string; initialColor: string; initialDirectorName: string }) {
  const t = useTranslations("branding.onboarding");
  const tB = useTranslations("branding");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [agencyName, setAgencyName] = React.useState(p.initialAgencyName);
  const [saasName, setSaasName] = React.useState(p.initialSaasName);
  const [primaryColor, setPrimaryColor] = React.useState(p.initialColor);
  const [directorFullName, setDirectorFullName] = React.useState(p.initialDirectorName);
  const [saving, setSaving] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await completeDirectorOnboardingAction({ agencyName, saasName, primaryColor, directorFullName, locale });
    setSaving(false);
    if (!res.ok) return toast({ title: tB(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("readyToast"), tone: "success" });
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl items-center px-4 py-10">
      <Card className="w-full">
        <CardHeader className="space-y-2 border-b border-border pb-5">
          <span className="flex size-10 items-center justify-center rounded-control bg-primary-subtle text-primary" aria-hidden="true"><Building2 className="size-5" /></span>
          <CardTitle className="text-2xl">{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-5">
            <OnboardingFields directorFullName={directorFullName} setDirectorFullName={setDirectorFullName} agencyName={agencyName} setAgencyName={setAgencyName} saasName={saasName} setSaasName={setSaasName} primaryColor={primaryColor} setPrimaryColor={setPrimaryColor} />
            <Button type="submit" disabled={saving} className="min-h-touch w-full sm:w-auto"><span>{saving ? tB("saving") : t("finishButton")}</span><ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" /></Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
