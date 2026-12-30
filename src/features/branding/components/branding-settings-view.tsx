"use client";

import * as React from "react";
import { ImagePlus, Palette, Save, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BrandLogoMark } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { AgencyBranding } from "@/lib/branding/types";
import {
  finalizeAgencyLogoUploadAction,
  prepareAgencyLogoUploadAction,
  removeAgencyLogoAction,
  updateAgencyBrandingAction,
} from "../actions";
import { BrandColorPicker } from "./brand-color-picker";

function detectLogoExt(mimeType: string): "png" | "jpg" | "webp" | null {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/jpeg") return "jpg";
  return null;
}

async function uploadAgencyLogoFile(file: File, locale: AppLocale): Promise<"ok" | "invalidFile" | "uploadFailed"> {
  const ext = detectLogoExt(file.type);
  if (!ext || file.size > 2 * 1024 * 1024) return "invalidFile";
  const prep = await prepareAgencyLogoUploadAction({ ext, mimeType: file.type as "image/png" | "image/jpeg" | "image/webp", size: file.size, locale });
  if (!prep.ok || !prep.signedUrl || !prep.storagePath) return "uploadFailed";
  const put = await fetch(prep.signedUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!put.ok) return "uploadFailed";
  const fin = await finalizeAgencyLogoUploadAction({ storagePath: prep.storagePath, locale });
  return fin.ok ? "ok" : "uploadFailed";
}

function LogoUploadSection({ initial, onUpdated }: { initial: AgencyBranding; onUpdated: () => void }) {
  const t = useTranslations("branding.logo");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    const status = await uploadAgencyLogoFile(file, locale);
    setBusy(false);
    if (status !== "ok") return toast({ title: t(status), tone: "danger" });
    toast({ title: t("uploaded"), tone: "success" });
    onUpdated();
  }

  async function handleRemove() {
    setBusy(true);
    const res = await removeAgencyLogoAction({ locale });
    setBusy(false);
    if (!res.ok) return toast({ title: t("uploadFailed"), tone: "danger" });
    toast({ title: t("removed"), tone: "success" });
    onUpdated();
  }

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-card border border-border bg-surface-subtle/50 p-4">
      <BrandLogoMark logoUrl={initial.logoUrl} alt={initial.name} size="lg" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium text-foreground">{t("title")}</p>
        <p className="text-xs text-muted-foreground">{t("hint")}</p>
      </div>
      <div className="flex items-center gap-2">
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-subtle sm:min-h-control-sm">
          <ImagePlus className="size-4" aria-hidden="true" />
          <span>{busy ? t("uploading") : t("choose")}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => void handleFileChange(e)} />
        </label>
        {initial.logoUrl ? <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void handleRemove()}><Trash2 className="size-4" aria-hidden="true" /><span>{t("remove")}</span></Button> : null}
      </div>
    </div>
  );
}

function BrandingFieldsGrid(p: { name: string; setName: (v: string) => void; saasName: string; setSaasName: (v: string) => void; defaultLocale: AppLocale; setDefaultLocale: (v: AppLocale) => void }) {
  const t = useTranslations("branding");
  const tLang = useTranslations("languageSwitcher.locales");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField id="branding-agency-name" label={t("agencyNameLabel")} hint={t("agencyNameHint")} required>
        <Input id="branding-agency-name" value={p.name} onChange={(e) => p.setName(e.target.value)} placeholder={t("agencyNamePlaceholder")} required />
      </FormField>
      <FormField id="branding-saas-name" label={t("saasNameLabel")} hint={t("saasNameHint")} required>
        <Input id="branding-saas-name" value={p.saasName} onChange={(e) => p.setSaasName(e.target.value)} placeholder={t("saasNamePlaceholder")} required />
      </FormField>
      <FormField id="branding-locale" label={t("defaultLocaleLabel")} hint={t("defaultLocaleHint")}>
        <Select value={p.defaultLocale} onValueChange={(v) => p.setDefaultLocale(v as AppLocale)}>
          <SelectTrigger id="branding-locale"><SelectValue placeholder={t("defaultLocaleLabel")} /></SelectTrigger>
          <SelectContent><SelectItem value="fr">{tLang("fr")}</SelectItem><SelectItem value="en">{tLang("en")}</SelectItem><SelectItem value="ar">{tLang("ar")}</SelectItem></SelectContent>
        </Select>
      </FormField>
    </div>
  );
}

export function BrandingSettingsView({ initial }: { initial: AgencyBranding }) {
  const t = useTranslations("branding");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = React.useState(initial.name);
  const [saasName, setSaasName] = React.useState(initial.saasName);
  const [primaryColor, setPrimaryColor] = React.useState(initial.primaryColor);
  const [defaultLocale, setDefaultLocale] = React.useState<AppLocale>(initial.defaultLocale);
  const [saving, setSaving] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await updateAgencyBrandingAction({ name, saasName, primaryColor, defaultLocale, locale });
    setSaving(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("saved"), tone: "success" });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card>
        <CardHeader className="flex flex-row items-start gap-3 border-b border-border/70 pb-4">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary" aria-hidden="true"><Palette className="size-4" /></span>
          <div className="space-y-0.5"><CardTitle className="text-base">{t("cardTitle")}</CardTitle><CardDescription>{t("cardDesc")}</CardDescription></div>
        </CardHeader>
        <CardContent className="space-y-5 pt-5">
          <LogoUploadSection initial={initial} onUpdated={() => router.refresh()} />
          <BrandingFieldsGrid name={name} setName={setName} saasName={saasName} setSaasName={setSaasName} defaultLocale={defaultLocale} setDefaultLocale={setDefaultLocale} />
          <div className="space-y-2"><p className="text-sm font-medium text-foreground">{t("colors.title")}</p><BrandColorPicker value={primaryColor} onChange={setPrimaryColor} /></div>
        </CardContent>
      </Card>
      <div className="flex justify-start"><Button type="submit" disabled={saving}><Save className="size-4" aria-hidden="true" /><span>{saving ? t("saving") : t("save")}</span></Button></div>
    </form>
  );
}
