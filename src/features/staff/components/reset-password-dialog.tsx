"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { resetStaffPasswordAction } from "../actions";
import type { StaffMember } from "../types";
import type { TemporaryPasswordReveal } from "./temporary-password-dialog";

async function submitPasswordReset({
  member,
  locale,
  onFail,
  onSuccess,
}: {
  member: StaffMember;
  locale: AppLocale;
  onFail: (errorKey: string) => void;
  onSuccess: (reveal: TemporaryPasswordReveal) => void;
}) {
  const res = await resetStaffPasswordAction({ staffId: member.id, locale });
  if (res.errorKey) {
    onFail(res.errorKey);
    return;
  }
  if (res.ok && res.temporaryPassword) {
    onSuccess({
      password: res.temporaryPassword,
      targetName: res.targetName ?? member.fullName,
      mode: "reset",
    });
  }
}

export function ResetPasswordConfirmDialog({
  member,
  open,
  onOpenChange,
  onSuccess,
}: {
  member: StaffMember | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (reveal: TemporaryPasswordReveal) => void;
}) {
  const t = useTranslations("staff");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [pending, setPending] = React.useState(false);

  if (!member) return null;

  async function handleConfirm() {
    if (!member) return;
    setPending(true);
    await submitPasswordReset({
      member,
      locale,
      onFail: (key) =>
        toast({
          title: t("errors.actionFailed"),
          description: t(`errors.${key}`),
          tone: "danger",
        }),
      onSuccess: (reveal) => {
        onOpenChange(false);
        onSuccess(reveal);
      },
    });
    setPending(false);
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("dialogs.resetPassword.title")}
      description={t("dialogs.resetPassword.description", { name: member.fullName })}
      confirmLabel={t("dialogs.resetPassword.confirm")}
      destructive={false}
      pending={pending}
      onConfirm={handleConfirm}
    />
  );
}
