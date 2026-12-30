"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  createDocumentFileSignedUrlAction,
  removeDocumentFileAction,
  updateDocumentStatusAction,
} from "../actions";
import { addYearlyDocumentAction, reuseDocumentFilesAction } from "../file-extra-actions";
import type {
  ChecklistDocumentItem,
  ChecklistTargetStatus,
  DocumentActionErrorKey,
  DocumentFileItem,
} from "../types";
import type { PreviewTarget } from "./document-dialogs";

function triggerBrowserDownload(url: string, fileName: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function useDocMutationRunner() {
  const t = useTranslations("documents");
  const router = useRouter();
  const { toast } = useToast();
  const [busyDocId, setBusyDocId] = React.useState<string | null>(null);

  const runForDoc = async (
    docId: string,
    fn: () => Promise<{ ok?: boolean; errorKey?: DocumentActionErrorKey }>,
    successTitleKey: string,
  ) => {
    setBusyDocId(docId);
    const res = await fn();
    setBusyDocId(null);
    if (!res.ok) {
      toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
      return false;
    }
    toast({ title: t(successTitleKey), tone: "success" });
    router.refresh();
    return true;
  };

  return { busyDocId, runForDoc, t, router, toast };
}

function useChecklistDialogState() {
  const [rejectTarget, setRejectTarget] = React.useState<ChecklistDocumentItem | null>(null);
  const [removeTarget, setRemoveTarget] = React.useState<DocumentFileItem | null>(null);
  const [previewTarget, setPreviewTarget] = React.useState<PreviewTarget | null>(null);
  const [addYearOpen, setAddYearOpen] = React.useState(false);
  const [addDocOpen, setAddDocOpen] = React.useState(false);
  const [adjustTarget, setAdjustTarget] = React.useState<ChecklistDocumentItem | null>(null);
  return {
    rejectTarget, setRejectTarget, removeTarget, setRemoveTarget,
    previewTarget, setPreviewTarget, addYearOpen, setAddYearOpen,
    addDocOpen, setAddDocOpen, adjustTarget, setAdjustTarget,
  };
}

export function useChecklistActions() {
  const locale = useLocale() as AppLocale;
  const { busyDocId, runForDoc, t, router, toast } = useDocMutationRunner();
  const [busyFileId, setBusyFileId] = React.useState<string | null>(null);
  const [addingYear, setAddingYear] = React.useState(false);
  const dialogs = useChecklistDialogState();

  const handleStatusChange = async (docId: string, status: ChecklistTargetStatus, reason?: string, visibleToStudent?: boolean) => {
    const ok = await runForDoc(docId, () => updateDocumentStatusAction({ studentDocumentId: docId, targetStatus: status, rejectionReason: reason, rejectionVisibleToStudent: visibleToStudent, locale }), "toasts.statusUpdatedTitle");
    if (ok) dialogs.setRejectTarget(null);
  };

  const handleSignedAccess = async (file: DocumentFileItem, mode: "preview" | "download") => {
    setBusyFileId(file.id);
    const res = await createDocumentFileSignedUrlAction({ fileId: file.id, mode, locale });
    setBusyFileId(null);
    if (!res.ok || !res.signedUrl) return toast({ title: t(`errors.${res.errorKey ?? "storageError"}`), tone: "danger" });
    if (mode === "preview") dialogs.setPreviewTarget({ signedUrl: res.signedUrl, mimeType: res.mimeType ?? file.mimeType, fileName: res.fileName ?? "document" });
    else triggerBrowserDownload(res.signedUrl, res.fileName ?? "document");
  };

  const handleConfirmRemove = async () => {
    if (!dialogs.removeTarget) return;
    setBusyFileId(dialogs.removeTarget.id);
    const res = await removeDocumentFileAction({ fileId: dialogs.removeTarget.id, locale });
    setBusyFileId(null);
    dialogs.setRemoveTarget(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.removedTitle"), tone: "success" });
    router.refresh();
  };

  const handleReuse = (targetDocId: string, sourceDocId: string) =>
    runForDoc(targetDocId, () => reuseDocumentFilesAction({ targetStudentDocumentId: targetDocId, sourceStudentDocumentId: sourceDocId, locale }), "toasts.reusedTitle");

  const handleAddYear = async (studentFileId: string, documentTypeId: string, yearLabel: string) => {
    setAddingYear(true);
    const res = await addYearlyDocumentAction({ studentFileId, documentTypeId, yearLabel, locale });
    setAddingYear(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    dialogs.setAddYearOpen(false);
    toast({ title: t("toasts.yearAddedTitle"), tone: "success" });
    router.refresh();
  };

  return { busyDocId, busyFileId, addingYear, ...dialogs, handleStatusChange, handleSignedAccess, handleConfirmRemove, handleReuse, handleAddYear };
}
