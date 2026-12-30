"use client";

import * as React from "react";
import { LogOut } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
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
    setPassword(""); setConfirmPassword("");
    toast({ title: t("passwordSaved"), tone: "success" });
    if (mustChangePassword) router.push("/portal");
    else router.refresh();
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">{t("passwordTitle")}</CardTitle><CardDescription>{t("passwordHint")}</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <FormField id={pwdId} label={t("newPassword")} required>
            <Input id={pwdId} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("newPasswordPlaceholder")} minLength={PORTAL_PASSWORD_MIN_LENGTH} required />
          </FormField>
          <FormField id={confirmId} label={t("confirmPassword")} required>
            <Input id={confirmId} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={t("confirmPasswordPlaceholder")} minLength={PORTAL_PASSWORD_MIN_LENGTH} required />
          </FormField>
          <Button type="submit" disabled={saving} className="min-h-touch">{saving ? t("saving") : t("savePassword")}</Button>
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
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-base text-muted-foreground">{t("subtitle")}</p>
      </div>
      {mustChangePassword ? (
        <div role="alert" className="rounded-card border border-warning-border bg-warning-bg p-4 text-sm text-warning-fg">{t("firstLoginNotice")}</div>
      ) : null}
      <PasswordChangeCard mustChangePassword={mustChangePassword} />
      <Card>
        <CardHeader><CardTitle className="text-lg">{t("signOutTitle")}</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" className="min-h-touch" onClick={() => void portalSignOutAction({ scope: "local", locale })}><LogOut className="size-4" aria-hidden="true" /><span>{t("signOutHere")}</span></Button>
          <Button type="button" variant="destructive" className="min-h-touch" onClick={() => void portalSignOutAction({ scope: "global", locale })}><LogOut className="size-4" aria-hidden="true" /><span>{t("signOutAll")}</span></Button>
        </CardContent>
      </Card>
    </div>
  );
}
