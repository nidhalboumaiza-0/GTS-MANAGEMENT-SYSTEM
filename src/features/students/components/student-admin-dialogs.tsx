"use client";

import * as React from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { deleteStudentAction, reassignStudentsAction } from "../admin-actions";
import type { StudentStaffOption } from "../types";

function ReassignBody({
  studentIds,
  staffMembers,
  defaultAssigneeId,
  onDone,
  onClose,
}: {
  studentIds: string[];
  staffMembers: StudentStaffOption[];
  defaultAssigneeId?: string;
  onDone?: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [assigneeId, setAssigneeId] = React.useState(defaultAssigneeId ?? (staffMembers[0]?.id ?? ""));
  const [saving, setSaving] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assigneeId) return;
    setSaving(true);
    const res = await reassignStudentsAction({ studentIds, assignedTo: assigneeId, locale });
    setSaving(false);
    if (res.errorKey) {
      toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
      return;
    }
    toast({ title: t("toasts.reassignedTitle"), description: t("toasts.reassignedDescription", { count: studentIds.length }), tone: "success" });
    onDone?.();
    onClose();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <FormField id="reassign-staff" label={t("dialogs.reassign.assigneeLabel")} required>
        <Select value={assigneeId} onValueChange={setAssigneeId}>
          <SelectTrigger id="reassign-staff"><SelectValue placeholder={t("dialogs.reassign.assigneePlaceholder")} /></SelectTrigger>
          <SelectContent>{staffMembers.map((s) => <SelectItem key={s.id} value={s.id}>{s.fullName}</SelectItem>)}</SelectContent>
        </Select>
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={saving || !assigneeId}>{saving ? t("form.saving") : t("dialogs.reassign.confirm")}</Button>
      </DialogFooter>
    </form>
  );
}

export function ReassignStudentsDialog({
  open,
  studentIds,
  staffMembers,
  defaultAssigneeId,
  onDone,
  onOpenChange,
}: {
  open: boolean;
  studentIds: string[];
  staffMembers: StudentStaffOption[];
  defaultAssigneeId?: string;
  onDone?: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("students");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("dialogs.reassign.title")}</DialogTitle>
          <DialogDescription>{t("dialogs.reassign.description", { count: studentIds.length })}</DialogDescription>
        </DialogHeader>
        {open ? <ReassignBody key={studentIds.join(",")} studentIds={studentIds} staffMembers={staffMembers} defaultAssigneeId={defaultAssigneeId} onDone={onDone} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function DeleteStudentBody({ studentId, studentFullName, onClose }: { studentId: string; studentFullName: string; onClose: () => void }) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [confirmText, setConfirmText] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const matchesName = confirmText.trim().toLowerCase() === studentFullName.trim().toLowerCase();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDeleting(true);
    setErrorKey(null);
    const res = await deleteStudentAction({ studentId, confirmText, locale });
    setDeleting(false);
    if (res.errorKey) { setErrorKey(res.errorKey); return; }
    toast({ title: t("toasts.deletedTitle"), description: t("toasts.deletedDescription", { name: studentFullName }), tone: "success" });
    onClose();
    router.push("/students");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <FormField id="delete-student-confirm" label={t("dialogs.delete.typeLabel", { name: studentFullName })} required>
        <Input id="delete-student-confirm" value={confirmText} placeholder={studentFullName} onChange={(e) => setConfirmText(e.target.value)} required />
      </FormField>
      {errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`errors.${errorKey}`)}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" variant="destructive" disabled={deleting || !matchesName}>{deleting ? t("dialogs.delete.deleting") : t("dialogs.delete.confirm")}</Button>
      </DialogFooter>
    </form>
  );
}

export function DeleteStudentDialog({
  open,
  studentId,
  studentFullName,
  onOpenChange,
}: {
  open: boolean;
  studentId: string;
  studentFullName: string;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("students");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("dialogs.delete.title", { name: studentFullName })}</DialogTitle>
          <DialogDescription>{t("dialogs.delete.description")}</DialogDescription>
        </DialogHeader>
        {open ? <DeleteStudentBody key={studentId} studentId={studentId} studentFullName={studentFullName} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
