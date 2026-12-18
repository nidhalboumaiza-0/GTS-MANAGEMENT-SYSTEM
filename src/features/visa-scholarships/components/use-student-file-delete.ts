"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { deleteStudentFileAction } from "../actions";
import type { StudentFileRecord } from "../types";

export function useStudentFileDelete(studentId: string) {
  const t = useTranslations("visaScholarships");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [deleteTarget, setDeleteTarget] = React.useState<StudentFileRecord | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteStudentFileAction({ studentFileId: deleteTarget.id, studentId, locale });
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.fileDeletedTitle"), tone: "success" });
    router.refresh();
  }

  return { deleteTarget, setDeleteTarget, deleting, confirmDelete };
}
