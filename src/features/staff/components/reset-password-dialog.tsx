"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { resetStaffPasswordAction } from "../actions";
import type { StaffMember } from "../types";
import type { TemporaryPasswordReveal } from "./temporary-password-dialog";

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
    const res = await resetStaffPasswordAction({
      staffId: member.id,
      locale,
    });
    setPending(false);

    if (res.errorKey) {
      toast({
        title: t("errors.actionFailed"),
        description: t(`errors.${res.errorKey}`),
        tone: "danger",
      });
      return;
    }
    if (res.ok && res.temporaryPassword) {
      onOpenChange(false);
      onSuccess({
        password: res.temporaryPassword,
        targetName: res.targetName ?? member.fullName,
        mode: "reset",
      });
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("dialogs.resetPassword.title")}
      description={t("dialogs.resetPassword.description", {
        name: member.fullName,
      })}
      confirmLabel={t("dialogs.resetPassword.confirm")}
      destructive={false}
      pending={pending}
      onConfirm={handleConfirm}
    />
  );
}
