"use client";

import * as React from "react";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/input";
import { PasswordInput } from "@/features/auth";
import type { AppLocale } from "@/i18n/routing";
import { portalLoginAction } from "../portal-actions";

function PortalLoginFields(p: {
  email: string; setEmail: (v: string) => void;
  password: string; setPassword: (v: string) => void;
  pending: boolean;
}) {
  const t = useTranslations("portal.login");
  const emailId = React.useId();
  const passwordId = React.useId();
  return (
    <>
      <FormField id={emailId} label={t("emailLabel")} required>
        <Input id={emailId} type="email" dir="ltr" autoComplete="email" autoFocus value={p.email} onChange={(e) => p.setEmail(e.target.value)} placeholder={t("emailPlaceholder")} disabled={p.pending} required />
      </FormField>
      <FormField id={passwordId} label={t("passwordLabel")} required>
        <PasswordInput id={passwordId} autoComplete="current-password" value={p.password} onChange={(e) => p.setPassword(e.target.value)} placeholder={t("passwordPlaceholder")} disabled={p.pending} required />
      </FormField>
    </>
  );
}

export function PortalLoginForm() {
  const t = useTranslations("portal.login");
  const locale = useLocale() as AppLocale;
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setErrorKey(null);
    const res = await portalLoginAction({ email, password, locale });
    setPending(false);
    if (res?.errorKey) setErrorKey(res.errorKey);
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
      {errorKey ? (
        <div role="alert" className="flex items-start gap-2 rounded-control border border-danger-border bg-danger-bg p-3 text-start text-sm font-medium text-danger-fg">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t(`errors.${errorKey}`)}</span>
        </div>
      ) : null}
      <PortalLoginFields email={email} setEmail={setEmail} password={password} setPassword={setPassword} pending={pending} />
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <LogIn className="size-4" aria-hidden="true" />}
        <span>{pending ? t("submitting") : t("submit")}</span>
      </Button>
    </form>
  );
}
