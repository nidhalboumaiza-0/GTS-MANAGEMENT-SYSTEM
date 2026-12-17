"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  finalizeDocumentUploadAction,
  prepareDocumentUploadAction,
} from "../actions";
import { prepareFileForUpload } from "../client-image";
import { sanitizeOriginalFileName } from "../schemas";
import { uploadFileToSignedUrl } from "../signed-upload";
import type { DocumentActionErrorKey, DocumentFileKind } from "../types";

export interface UploadProgressState {
  studentDocumentId: string;
  fileName: string;
  percent: number;
  currentIndex: number;
  totalFiles: number;
}

async function transferPreparedFile(opts: {
  studentDocumentId: string;
  kind: DocumentFileKind;
  originalName: string;
  replaceFileId?: string;
  locale: AppLocale;
  prepared: Extract<Awaited<ReturnType<typeof prepareFileForUpload>>, { ok: true }>;
  onPercent: (pct: number) => void;
  onError: (docId: string, errorKey: DocumentActionErrorKey) => void;
}): Promise<boolean> {
  const ticket = await prepareDocumentUploadAction({
    studentDocumentId: opts.studentDocumentId,
    ext: opts.prepared.ext,
    mimeType: opts.prepared.mimeType,
    size: opts.prepared.size,
    locale: opts.locale,
  });
  if (!ticket.ok || !ticket.signedUrl || !ticket.storagePath) {
    opts.onError(opts.studentDocumentId, ticket.errorKey ?? "storageError");
    return false;
  }

  try {
    await uploadFileToSignedUrl({ signedUrl: ticket.signedUrl, file: opts.prepared.file, onProgress: opts.onPercent });
  } catch {
    opts.onError(opts.studentDocumentId, "storageError");
    return false;
  }

  const finalized = await finalizeDocumentUploadAction({
    studentDocumentId: opts.studentDocumentId,
    kind: opts.kind,
    originalName: opts.originalName,
    storagePath: ticket.storagePath,
    mimeType: opts.prepared.mimeType,
    size: opts.prepared.size,
    replaceFileId: opts.replaceFileId,
    locale: opts.locale,
  });
  if (!finalized.ok) {
    opts.onError(opts.studentDocumentId, finalized.errorKey ?? "actionFailed");
    return false;
  }
  return true;
}

async function runSingleFileUpload(opts: {
  studentDocumentId: string;
  file: File;
  kind: DocumentFileKind;
  replaceFileId?: string;
  index: number;
  total: number;
  locale: AppLocale;
  onStart: (state: UploadProgressState) => void;
  onPercent: (pct: number) => void;
  onError: (docId: string, errorKey: DocumentActionErrorKey) => void;
}): Promise<boolean> {
  const prepared = await prepareFileForUpload(opts.file);
  if (!prepared.ok) {
    opts.onError(opts.studentDocumentId, prepared.errorKey);
    return false;
  }

  opts.onStart({
    studentDocumentId: opts.studentDocumentId,
    fileName: opts.file.name,
    percent: 5,
    currentIndex: opts.index + 1,
    totalFiles: opts.total,
  });
  return transferPreparedFile({
    ...opts,
    originalName: sanitizeOriginalFileName(opts.file.name),
    prepared,
  });
}

function omitKey(record: Record<string, string>, key: string): Record<string, string> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

export function useDocumentUpload() {
  const t = useTranslations("documents");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [progress, setProgress] = React.useState<UploadProgressState | null>(null);
  const [errorByDoc, setErrorByDoc] = React.useState<Record<string, string>>({});

  const reportDocError = (docId: string, errorKey: DocumentActionErrorKey) => {
    const message = t(`errors.${errorKey}`);
    setErrorByDoc((prev) => ({ ...prev, [docId]: message }));
    toast({ title: message, tone: "danger" });
  };

  async function uploadFiles(opts: {
    studentDocumentId: string;
    fileList: FileList | File[] | null;
    kind: DocumentFileKind;
    replaceFileId?: string;
  }) {
    const files = opts.fileList ? Array.from(opts.fileList) : [];
    if (files.length === 0) return;

    setErrorByDoc((prev) => omitKey(prev, opts.studentDocumentId));
    let successCount = 0;
    for (let i = 0; i < files.length; i += 1) {
      const ok = await runSingleFileUpload({
        studentDocumentId: opts.studentDocumentId, file: files[i], kind: opts.kind,
        replaceFileId: i === 0 ? opts.replaceFileId : undefined,
        index: i, total: files.length, locale, onStart: setProgress,
        onPercent: (pct) => setProgress((prev) => (prev ? { ...prev, percent: pct } : prev)),
        onError: reportDocError,
      });
      if (ok) successCount += 1;
    }
    setProgress(null);
    if (successCount > 0) {
      toast({ title: opts.replaceFileId ? t("toasts.replacedTitle") : t("toasts.uploadedTitle", { count: successCount }), tone: "success" });
      router.refresh();
    }
  }

  return { progress, errorByDoc, uploadFiles };
}
