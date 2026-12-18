"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveStudentCredentialAction } from "../actions";

interface EditCredentialsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentId: string;
  initialEmail: string;
  hasExisting: boolean;
  onSaved: () => void;
}

function PasswordInputField({
  password,
  showPassword,
  disabled,
  onChange,
  onToggleShow,
}: {
  password: string;
  showPassword: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
  onToggleShow: () => void;
}) {
  const t = useTranslations("credentials");
  return (
    <FormField id="cred-password-input" label={t("fields.password")} required>
      <div className="relative flex items-center">
        <Input
          id="cred-password-input"
          type={showPassword ? "text" : "password"}
          dir="ltr"
          autoComplete="new-password"
          placeholder={t("fields.passwordPlaceholder")}
          className="pe-10"
          value={password}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          required
        />
        <button
          type="button"
          aria-label={t(showPassword ? "actions.hidePassword" : "actions.showPassword")}
          aria-pressed={showPassword}
          onClick={onToggleShow}
          className="absolute end-1.5 flex min-h-touch min-w-touch items-center justify-center rounded-control text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control-sm sm:min-w-control-sm"
        >
          {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      </div>
    </FormField>
  );
}

function useEditCredentialsSubmit(p: {
  studentId: string;
  hasExisting: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("credentials");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function submit(email: string, password: string): Promise<boolean> {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) { setErrorMsg(t("errors.emailRequired")); return false; }
    if (!password) { setErrorMsg(t("errors.passwordRequired")); return false; }
    setPending(true);
    setErrorMsg(null);
    const res = await saveStudentCredentialAction({ studentId: p.studentId, email: trimmedEmail, password, locale });
    setPending(false);
    if (!res.ok) { setErrorMsg(t(`errors.${res.errorKey ?? "actionFailed"}`)); return false; }
    p.onSaved();
    p.onClose();
    toast({ title: t(p.hasExisting ? "toasts.changed" : "toasts.saved"), tone: "success" });
    router.refresh();
    return true;
  }

  return { pending, errorMsg, submit };
}

function EditCredentialsForm({
  studentId,
  initialEmail,
  hasExisting,
  onClose,
  onSaved,
}: {
  studentId: string;
  initialEmail: string;
  hasExisting: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("credentials");
  const tCommon = useTranslations("common");
  const [email, setEmail] = React.useState(initialEmail);
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const { pending, errorMsg, submit } = useEditCredentialsSubmit({ studentId, hasExisting, onClose, onSaved });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await submit(email, password)) setPassword("");
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <FormField id="cred-email-input" label={t("fields.email")} required>
        <Input id="cred-email-input" type="email" dir="ltr" autoComplete="off" placeholder={t("fields.emailPlaceholder")} value={email} onChange={(e) => setEmail(e.target.value)} disabled={pending} required />
      </FormField>
      <PasswordInputField password={password} showPassword={showPassword} disabled={pending} onChange={setPassword} onToggleShow={() => setShowPassword((prev) => !prev)} />
      {errorMsg ? <p role="alert" className="text-xs font-medium text-danger-fg">{errorMsg}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending}>{pending ? t("actions.saving") : t("actions.save")}</Button>
      </DialogFooter>
    </form>
  );
}

export function EditCredentialsDialog({
  open,
  onOpenChange,
  studentId,
  initialEmail,
  hasExisting,
  onSaved,
}: EditCredentialsDialogProps) {
  const t = useTranslations("credentials");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(hasExisting ? "dialog.changeTitle" : "dialog.setTitle")}</DialogTitle>
          <DialogDescription>{t("dialog.description")}</DialogDescription>
        </DialogHeader>
        {open ? (
          <EditCredentialsForm
            key={`${studentId}-${initialEmail}`}
            studentId={studentId}
            initialEmail={initialEmail}
            hasExisting={hasExisting}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
