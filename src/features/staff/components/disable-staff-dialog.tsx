"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { disableStaffAction } from "../actions";
import type { ReassignCandidate, StaffMember } from "../types";

function DisableStaffContent({
  member,
  candidates,
  onClose,
}: {
  member: StaffMember;
  candidates: ReassignCandidate[];
  onClose: () => void;
}) {
  const t = useTranslations("staff");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [pending, setPending] = React.useState(false);
  const [reassignTarget, setReassignTarget] = React.useState<string>(() =>
    member.studentCount > 0 && candidates.length > 0 ? candidates[0].id : "none",
  );
  const selectId = React.useId();

  async function handleConfirm() {
    setPending(true);
    const res = await disableStaffAction({
      staffId: member.id,
      reassignToId: reassignTarget === "none" ? "" : reassignTarget,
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

    onClose();
    toast({
      title: t("toasts.disabledTitle"),
      description:
        res.reassignedCount && res.reassignedCount > 0
          ? t("toasts.disabledWithReassign", {
              name: member.fullName,
              count: res.reassignedCount,
            })
          : t("toasts.disabledDescription", { name: member.fullName }),
      tone: "success",
    });
  }

  return (
    <>
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <DialogTitle>
              {t("dialogs.disable.title", { name: member.fullName })}
            </DialogTitle>
            <DialogDescription>
              {t("dialogs.disable.description")}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      {member.studentCount > 0 ? (
        <div className="mt-4 space-y-3 rounded-card border border-warning-border bg-warning-bg p-3.5">
          <p className="text-sm font-medium text-warning-fg">
            {t("dialogs.disable.hasStudentsWarning", {
              count: member.studentCount,
            })}
          </p>
          {candidates.length > 0 ? (
            <FormField
              id={selectId}
              label={t("dialogs.disable.reassignLabel")}
            >
              <Select value={reassignTarget} onValueChange={setReassignTarget}>
                <SelectTrigger id={selectId}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.fullName}
                    </SelectItem>
                  ))}
                  <SelectItem value="none">
                    {t("dialogs.disable.keepUnchanged")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("dialogs.disable.noCandidates")}
            </p>
          )}
        </div>
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onClose}
        >
          {tCommon("cancel")}
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={pending}
          onClick={handleConfirm}
        >
          {pending
            ? t("dialogs.disable.submitting")
            : reassignTarget !== "none" && member.studentCount > 0
              ? t("dialogs.disable.confirmReassign")
              : t("dialogs.disable.confirm")}
        </Button>
      </DialogFooter>
    </>
  );
}

export function DisableStaffDialog({
  member,
  candidates,
  open,
  onOpenChange,
}: {
  member: StaffMember | null;
  candidates: ReassignCandidate[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!member) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <DisableStaffContent
            key={member.id}
            member={member}
            candidates={candidates}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
