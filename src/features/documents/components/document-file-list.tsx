"use client";

import * as React from "react";
import { Download, Eye, FileImage, FileText, RefreshCw, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DOCUMENT_INPUT_ACCEPT } from "../schemas";
import type { DocumentFileItem, DocumentFileKind } from "../types";

function formatFileSize(bytes: number, fmt: (n: number) => string, kb: string, mb: string) {
  if (bytes >= 1024 * 1024) return `${fmt(Number((bytes / (1024 * 1024)).toFixed(1)))} ${mb}`;
  return `${fmt(Math.max(1, Math.round(bytes / 1024)))} ${kb}`;
}

function FileRowMetadata({ file, index }: { file: DocumentFileItem; index: number }) {
  const t = useTranslations("documents");
  const format = useFormatter();
  const isPdf = file.mimeType === "application/pdf";
  const formatTag = isPdf ? "PDF" : file.mimeType === "image/png" ? "PNG" : "JPG";

  const displayName = file.originalName ?? t("files.fileLabel", { index: index + 1 });

  return (
    <div className="flex min-w-0 items-start gap-2.5">
      {isPdf ? (
        <FileText className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      ) : (
        <FileImage className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      )}
      <div className="min-w-0 space-y-0.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-medium text-foreground">
          <span className="max-w-full truncate" title={displayName}>
            {displayName}
          </span>
          <Badge tone="neutral">{formatTag}</Badge>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {formatFileSize(file.size, format.number, t("files.unitKb"), t("files.unitMb"))}
          </span>
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {file.uploadedByName ? `${file.uploadedByName} · ` : ""}
          <time dateTime={file.createdAt}>
            {format.dateTime(new Date(file.createdAt), {
              dateStyle: "short",
              timeStyle: "short",
              timeZone: "Africa/Tunis",
            })}
          </time>
        </p>
      </div>
    </div>
  );
}

function FileEditButtons({
  file,
  isBusy,
  onReplace,
  onRequestRemove,
}: {
  file: DocumentFileItem;
  isBusy: boolean;
  onReplace: (file: DocumentFileItem, newFiles: FileList | null) => void;
  onRequestRemove: (file: DocumentFileItem) => void;
}) {
  const t = useTranslations("documents");
  const replaceInputRef = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={replaceInputRef}
        type="file"
        accept={DOCUMENT_INPUT_ACCEPT}
        className="sr-only"
        onChange={(e) => { onReplace(file, e.target.files); e.target.value = ""; }}
      />
      <Button type="button" variant="ghost" size="sm" disabled={isBusy} onClick={() => replaceInputRef.current?.click()}>
        <RefreshCw className="size-3.5" aria-hidden="true" />
        <span>{t("actions.replace")}</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isBusy}
        className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
        onClick={() => onRequestRemove(file)}
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
        <span>{t("actions.remove")}</span>
      </Button>
    </>
  );
}

function FileRowActions({
  file,
  canEdit,
  isBusy,
  onPreview,
  onDownload,
  onReplace,
  onRequestRemove,
}: {
  file: DocumentFileItem;
  canEdit: boolean;
  isBusy: boolean;
  onPreview: (file: DocumentFileItem) => void;
  onDownload: (file: DocumentFileItem) => void;
  onReplace: (file: DocumentFileItem, newFiles: FileList | null) => void;
  onRequestRemove: (file: DocumentFileItem) => void;
}) {
  const t = useTranslations("documents");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={() => onPreview(file)}>
        <Eye className="size-3.5" aria-hidden="true" />
        <span>{t("actions.preview")}</span>
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={() => onDownload(file)}>
        <Download className="size-3.5" aria-hidden="true" />
        <span>{t("actions.download")}</span>
      </Button>
      {canEdit ? (
        <FileEditButtons
          file={file}
          isBusy={isBusy}
          onReplace={onReplace}
          onRequestRemove={onRequestRemove}
        />
      ) : null}
    </div>
  );
}

function FileKindSection({
  kind,
  files,
  canEdit,
  busyFileId,
  onPreview,
  onDownload,
  onReplace,
  onRequestRemove,
}: {
  kind: DocumentFileKind;
  files: DocumentFileItem[];
  canEdit: boolean;
  busyFileId: string | null;
  onPreview: (file: DocumentFileItem) => void;
  onDownload: (file: DocumentFileItem) => void;
  onReplace: (file: DocumentFileItem, newFiles: FileList | null) => void;
  onRequestRemove: (file: DocumentFileItem) => void;
}) {
  const t = useTranslations("documents");
  if (files.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t(`files.kinds.${kind}`)} ({files.length})
      </h4>
      <ul className="space-y-1.5">
        {files.map((file, idx) => (
          <li
            key={file.id}
            className="flex flex-col gap-2 rounded-control border border-border bg-muted/30 p-2.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <FileRowMetadata file={file} index={idx} />
            <FileRowActions
              file={file}
              canEdit={canEdit}
              isBusy={busyFileId === file.id}
              onPreview={onPreview}
              onDownload={onDownload}
              onReplace={onReplace}
              onRequestRemove={onRequestRemove}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DocumentFileList({
  files,
  needsTranslation,
  canEdit,
  busyFileId,
  onPreview,
  onDownload,
  onReplace,
  onRequestRemove,
}: {
  files: DocumentFileItem[];
  needsTranslation: boolean;
  canEdit: boolean;
  busyFileId: string | null;
  onPreview: (file: DocumentFileItem) => void;
  onDownload: (file: DocumentFileItem) => void;
  onReplace: (file: DocumentFileItem, newFiles: FileList | null) => void;
  onRequestRemove: (file: DocumentFileItem) => void;
}) {
  const t = useTranslations("documents");
  if (files.length === 0) {
    return <p className="text-xs text-muted-foreground">{t("files.none")}</p>;
  }

  const originalFiles = files.filter((f) => f.kind === "original");
  const translationFiles = files.filter((f) => f.kind === "translation");
  const kinds: Array<{ kind: DocumentFileKind; list: DocumentFileItem[] }> = [
    { kind: "original", list: originalFiles },
    ...(needsTranslation || translationFiles.length > 0
      ? [{ kind: "translation" as const, list: translationFiles }]
      : []),
  ];

  return (
    <div className="space-y-3">
      {kinds.map((section) => (
        <FileKindSection
          key={section.kind}
          kind={section.kind}
          files={section.list}
          canEdit={canEdit}
          busyFileId={busyFileId}
          onPreview={onPreview}
          onDownload={onDownload}
          onReplace={onReplace}
          onRequestRemove={onRequestRemove}
        />
      ))}
    </div>
  );
}
