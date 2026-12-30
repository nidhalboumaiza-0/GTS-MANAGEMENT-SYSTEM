"use client";

import * as React from "react";
import { Plus, UserPlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { createDirectorAccountAction } from "../actions";

function CreateDirectorForm({
  onCancel,
  onSuccess,
}: {
  onCancel: () => void;
  onSuccess: () => void;
}) {
  const t = useTranslations("superAdmin.createDirector");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorKey(null);
    const res = await createDirectorAccountAction({ email, password, locale });
    setSaving(false);
    if (!res.ok) {
      setErrorKey(res.errorKey ?? "actionFailed");
      return;
    }
    toast({ title: t("createdToast"), tone: "success" });
    onSuccess();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <FormField id="sa-dir-email" label={t("emailLabel")} required>
        <Input id="sa-dir-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} required />
      </FormField>
      <FormField id="sa-dir-password" label={t("passwordLabel")} hint={t("passwordHint")} required>
        <Input id="sa-dir-password" type="password" dir="ltr" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("passwordPlaceholder")} required />
      </FormField>
      {errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`errors.${errorKey}`)}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={saving}>
          <UserPlus className="size-4" aria-hidden="true" />
          <span>{saving ? t("creating") : t("submit")}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CreateDirectorDialog() {
  const t = useTranslations("superAdmin.createDirector");
  const router = useRouter();
  const [open, setOpen] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" className="min-h-touch sm:min-h-control-sm" data-testid="open-create-director">
          <Plus className="size-4" aria-hidden="true" />
          <span>{t("trigger")}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {open ? (
          <CreateDirectorForm
            onCancel={() => setOpen(false)}
            onSuccess={() => {
              setOpen(false);
              router.refresh();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
