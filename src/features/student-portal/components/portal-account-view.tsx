"use client";

import * as React from "react";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { PasswordInput } from "@/features/auth";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { portalChangePasswordAction, portalSignOutAction } from "../portal-actions";
import { PORTAL_PASSWORD_MIN_LENGTH } from "../schemas";

function PasswordChangeCard({ mustChangePassword }: { mustChangePassword: boolean }) {
  const t = useTranslations("portal.account");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const pwdId = React.useId();
  const confirmId = React.useId();
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < PORTAL_PASSWORD_MIN_LENGTH || password !== confirmPassword) {
      return toast({ title: t("passwordRuleError"), tone: "danger" });
    }
    setSaving(true);
    const res = await portalChangePasswordAction({ password, confirmPassword, locale });
    setSaving(false);
    if (!res.ok) return toast({ title: t("saveError"), tone: "danger" });
    setPassword("");
    setConfirmPassword("");
    toast({ title: t("passwordSaved"), tone: "success" });
    if (mustChangePassword) router.push("/portal");
    else router.refresh();
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-3 border-b border-border/70 pb-4">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-control bg-primary-subtle text-primary" aria-hidden="true">
          <KeyRound className="size-4" />
        </span>
        <div className="space-y-0.5">
          <CardTitle className="text-base">{t("passwordTitle")}</CardTitle>
          <CardDescription>{t("passwordHint")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="pt-5">
        <form onSubmit={(e) => void handleSave(e)} className="max-w-md space-y-4">
          <FormField id={pwdId} label={t("newPassword")} required>
            <PasswordInput id={pwdId} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("newPasswordPlaceholder")} minLength={PORTAL_PASSWORD_MIN_LENGTH} required />
          </FormField>
          <FormField id={confirmId} label={t("confirmPassword")} required>
            <PasswordInput id={confirmId} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={t("confirmPasswordPlaceholder")} minLength={PORTAL_PASSWORD_MIN_LENGTH} required />
          </FormField>
          <Button type="submit" disabled={saving} className="min-h-touch sm:min-h-control">{saving ? t("saving") : t("savePassword")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function PortalAccountView({ mustChangePassword }: { mustChangePassword: boolean }) {
  const t = useTranslations("portal.account");
  const locale = useLocale() as AppLocale;
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      {mustChangePassword ? (
        <div role="alert" className="rounded-card border border-warning-border bg-warning-bg p-4 text-sm font-medium text-warning-fg">{t("firstLoginNotice")}</div>
      ) : null}
      <PasswordChangeCard mustChangePassword={mustChangePassword} />
      <Card>
        <CardHeader className="flex flex-row items-start gap-3 border-b border-border/70 pb-4">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-foreground" aria-hidden="true">
            <ShieldCheck className="size-4" />
          </span>
          <CardTitle className="text-base">{t("signOutTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3 pt-5">
          <Button type="button" variant="outline" className="min-h-touch sm:min-h-control" onClick={() => void portalSignOutAction({ scope: "local", locale })}><LogOut className="size-4" aria-hidden="true" /><span>{t("signOutHere")}</span></Button>
          <Button type="button" variant="destructive" className="min-h-touch sm:min-h-control" onClick={() => void portalSignOutAction({ scope: "global", locale })}><LogOut className="size-4" aria-hidden="true" /><span>{t("signOutAll")}</span></Button>
        </CardContent>
      </Card>
    </div>
  );
}
