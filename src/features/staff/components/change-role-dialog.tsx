"use client";

import * as React from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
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
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { setStaffRoleAction } from "../actions";
import type { StaffMember, StaffRole } from "../types";

function RolePowersList({ promoting }: { promoting: boolean }) {
  const t = useTranslations("staff.dialogs.roleChange");
  const keys = promoting
    ? ["students", "lists", "settings", "employees"]
    : ["demoteStudents", "demoteLists", "demoteSettings", "demoteEmployees"];
  return (
    <ul className="mt-3 list-disc space-y-1.5 rounded-card border border-border bg-surface-subtle p-3.5 ps-8 text-sm text-foreground">
      {keys.map((k) => <li key={k}>{t(`powers.${k}`)}</li>)}
    </ul>
  );
}

function ChangeRoleBody({ member, onClose }: { member: StaffMember; onClose: () => void }) {
  const t = useTranslations("staff");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = React.useState(false);

  const nextRole: StaffRole = member.role === "admin" ? "employee" : "admin";
  const promoting = nextRole === "admin";
  const Icon = promoting ? ShieldCheck : ShieldOff;

  async function handleConfirm() {
    setPending(true);
    const res = await setStaffRoleAction({ staffId: member.id, role: nextRole, locale });
    setPending(false);
    if (res.errorKey) {
      toast({ title: t("errors.actionFailed"), description: t(`errors.${res.errorKey}`), tone: "danger" });
      return;
    }
    onClose();
    toast({
      title: t(promoting ? "toasts.promotedTitle" : "toasts.demotedTitle"),
      description: t(promoting ? "toasts.promotedDescription" : "toasts.demotedDescription", { name: member.fullName }),
      tone: "success",
    });
    router.refresh();
  }

  return (
    <>
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className={`flex size-10 shrink-0 items-center justify-center rounded-full ${promoting ? "bg-primary-subtle text-primary" : "bg-warning-bg text-warning-fg"}`}>
            <Icon className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <DialogTitle>{t(`dialogs.roleChange.${promoting ? "promoteTitle" : "demoteTitle"}`, { name: member.fullName })}</DialogTitle>
            <DialogDescription>{t(`dialogs.roleChange.${promoting ? "promoteDescription" : "demoteDescription"}`, { name: member.fullName })}</DialogDescription>
          </div>
        </div>
      </DialogHeader>
      <RolePowersList promoting={promoting} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="button" variant={promoting ? "default" : "destructive"} disabled={pending} onClick={() => void handleConfirm()}>
          {t(`dialogs.roleChange.${promoting ? "confirmPromote" : "confirmDemote"}`)}
        </Button>
      </DialogFooter>
    </>
  );
}

export function ChangeRoleDialog({
  member,
  open,
  onOpenChange,
}: {
  member: StaffMember | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!member) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open ? <ChangeRoleBody key={`${member.id}-${member.role}`} member={member} onClose={() => onOpenChange(false)} /> : null}</DialogContent>
    </Dialog>
  );
}
