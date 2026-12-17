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
import type {
  ChecklistDocumentItem,
  ChecklistTargetStatus,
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

export function useChecklistActions() {
  const t = useTranslations("documents");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();

  const [busyDocId, setBusyDocId] = React.useState<string | null>(null);
  const [busyFileId, setBusyFileId] = React.useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<ChecklistDocumentItem | null>(null);
  const [removeTarget, setRemoveTarget] = React.useState<DocumentFileItem | null>(null);
  const [previewTarget, setPreviewTarget] = React.useState<PreviewTarget | null>(null);

  const handleStatusChange = async (docId: string, status: ChecklistTargetStatus, reason?: string) => {
    setBusyDocId(docId);
    const res = await updateDocumentStatusAction({ studentDocumentId: docId, targetStatus: status, rejectionReason: reason, locale });
    setBusyDocId(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    setRejectTarget(null);
    toast({ title: t("toasts.statusUpdatedTitle"), tone: "success" });
    router.refresh();
  };

  const handleSignedAccess = async (file: DocumentFileItem, mode: "preview" | "download") => {
    setBusyFileId(file.id);
    const res = await createDocumentFileSignedUrlAction({ fileId: file.id, mode, locale });
    setBusyFileId(null);
    if (!res.ok || !res.signedUrl) return toast({ title: t(`errors.${res.errorKey ?? "storageError"}`), tone: "danger" });
    if (mode === "preview") {
      setPreviewTarget({ signedUrl: res.signedUrl, mimeType: res.mimeType ?? file.mimeType, fileName: res.fileName ?? "document" });
      return;
    }
    triggerBrowserDownload(res.signedUrl, res.fileName ?? "document");
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setBusyFileId(removeTarget.id);
    const res = await removeDocumentFileAction({ fileId: removeTarget.id, locale });
    setBusyFileId(null);
    setRemoveTarget(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.removedTitle"), tone: "success" });
    router.refresh();
  };

  return {
    busyDocId, busyFileId, rejectTarget, setRejectTarget, removeTarget, setRemoveTarget,
    previewTarget, setPreviewTarget, handleStatusChange, handleSignedAccess, handleConfirmRemove,
  };
}
