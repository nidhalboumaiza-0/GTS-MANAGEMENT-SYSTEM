"use client";

import * as React from "react";
import { GraduationCap } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import type { AppLocale } from "@/i18n/routing";
import { portalLoginAction } from "../portal-actions";
import { PortalLanguageSwitch } from "./portal-shell";

function PortalLoginFields() {
  const t = useTranslations("portal.login");
  const locale = useLocale() as AppLocale;
  const emailId = React.useId();
  const passwordId = React.useId();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true); setErrorKey(null);
    const res = await portalLoginAction({ email, password, locale });
    setPending(false);
    if (res?.errorKey) setErrorKey(res.errorKey);
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {errorKey ? <div role="alert" className="rounded-control border border-danger-border bg-danger-bg px-3.5 py-2.5 text-sm text-danger-fg">{t(`errors.${errorKey}`)}</div> : null}
      <FormField id={emailId} label={t("emailLabel")} required>
        <Input id={emailId} type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} required />
      </FormField>
      <FormField id={passwordId} label={t("passwordLabel")} required>
        <Input id={passwordId} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("passwordPlaceholder")} required />
      </FormField>
      <Button type="submit" disabled={pending} className="min-h-touch w-full text-base">{pending ? t("submitting") : t("submit")}</Button>
    </form>
  );
}

export function PortalLoginForm() {
  const t = useTranslations("portal.login");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-card bg-primary text-primary-foreground"><GraduationCap className="size-5" aria-hidden="true" /></span>
          <span className="text-lg font-semibold tracking-tight text-foreground">{t("brand")}</span>
        </div>
        <PortalLanguageSwitch />
      </div>
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1.5"><CardTitle className="text-2xl">{t("title")}</CardTitle><CardDescription>{t("subtitle")}</CardDescription></CardHeader>
        <CardContent><PortalLoginFields /></CardContent>
      </Card>
    </div>
  );
}
