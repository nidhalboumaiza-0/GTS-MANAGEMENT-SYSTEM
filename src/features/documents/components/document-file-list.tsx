"use client";

import * as React from "react";
import { Download, Eye, FileImage, FileText, RefreshCw, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { DOCUMENT_INPUT_ACCEPT } from "../schemas";
import type { DocumentFileItem, DocumentFileKind } from "../types";

interface FileListActions {
  canEdit: boolean;
  busyFileId: string | null;
  onPreview: (file: DocumentFileItem) => void;
  onDownload: (file: DocumentFileItem) => void;
  onReplace: (file: DocumentFileItem, newFiles: FileList | null) => void;
  onRequestRemove: (file: DocumentFileItem) => void;
}

const FORMAT_TAGS: Record<string, string> = { "application/pdf": "PDF", "image/png": "PNG" };

function formatFileSize(bytes: number, fmt: (n: number) => string, kb: string, mb: string) {
  if (bytes >= 1024 * 1024) return `${fmt(Number((bytes / (1024 * 1024)).toFixed(1)))} ${mb}`;
  return `${fmt(Math.max(1, Math.round(bytes / 1024)))} ${kb}`;
}

function FileIdentity({ file, index }: { file: DocumentFileItem; index: number }) {
  const t = useTranslations("documents");
  const format = useFormatter();
  const Icon = file.mimeType === "application/pdf" ? FileText : FileImage;
  const displayName = file.originalName ?? t("files.fileLabel", { index: index + 1 });
  const size = formatFileSize(file.size, format.number, t("files.unitKb"), t("files.unitMb"));
  const uploadedAt = format.dateTime(new Date(file.createdAt), { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" });

  return (
    <div className="flex min-w-0 items-start gap-2 text-xs">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground" title={displayName}><bdi>{displayName}</bdi></p>
        <p className="flex flex-wrap gap-x-2 text-muted-foreground">
          <span>{FORMAT_TAGS[file.mimeType] ?? "JPG"}</span>
          <span className="tabular-nums">{size}</span>
          {file.uploadedByStudent ? <span className="rounded-badge border border-primary-border bg-primary-subtle px-1.5 py-0.5 text-xs font-medium text-primary">{t("files.uploadedByStudent")}</span> : file.uploadedByName ? <span>{file.uploadedByName}</span> : null}
          <time dateTime={file.createdAt} className="tabular-nums">{uploadedAt}</time>
        </p>
      </div>
    </div>
  );
}

function FileEditButtons({ file, isBusy, onReplace, onRequestRemove }: { file: DocumentFileItem; isBusy: boolean } & Pick<FileListActions, "onReplace" | "onRequestRemove">) {
  const t = useTranslations("documents.actions");
  const replaceInputRef = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={replaceInputRef}
        type="file"
        tabIndex={-1}
        aria-label={t("replace")}
        accept={DOCUMENT_INPUT_ACCEPT}
        className="hidden"
        onChange={(e) => { onReplace(file, e.target.files); e.target.value = ""; }}
      />
      <Button type="button" variant="ghost" size="sm" disabled={isBusy} aria-label={t("replace")} title={t("replace")} onClick={() => replaceInputRef.current?.click()}>
        <RefreshCw className="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isBusy}
        aria-label={t("remove")}
        title={t("remove")}
        className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
        onClick={() => onRequestRemove(file)}
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
      </Button>
    </>
  );
}

function FileRow({ file, index, ...actions }: { file: DocumentFileItem; index: number } & FileListActions) {
  const t = useTranslations("documents.actions");
  const isBusy = actions.busyFileId === file.id;
  return (
    <li className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <FileIdentity file={file} index={index} />
      <div className="-ms-3 flex shrink-0 flex-wrap items-center sm:ms-0">
        <Button type="button" variant="ghost" size="sm" disabled={isBusy} onClick={() => actions.onPreview(file)}>
          <Eye className="size-3.5" aria-hidden="true" />
          <span>{t("preview")}</span>
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={isBusy} onClick={() => actions.onDownload(file)}>
          <Download className="size-3.5" aria-hidden="true" />
          <span>{t("download")}</span>
        </Button>
        {actions.canEdit ? <FileEditButtons file={file} isBusy={isBusy} onReplace={actions.onReplace} onRequestRemove={actions.onRequestRemove} /> : null}
      </div>
    </li>
  );
}

const FILE_KINDS: DocumentFileKind[] = ["original", "translation"];

/** Files of one document. Originals and translations are only named apart when it helps. */
export function DocumentFileList({ files, ...actions }: { files: DocumentFileItem[] } & FileListActions) {
  const t = useTranslations("documents.files.kinds");
  if (files.length === 0) return null;
  const showKinds = files.length > 1 || files[0]?.kind === "translation";

  return (
    <div className="space-y-2">
      {FILE_KINDS.map((kind) => ({ kind, list: files.filter((f) => f.kind === kind) }))
        .filter((group) => group.list.length > 0)
        .map(({ kind, list }) => (
          <div key={kind} className="space-y-1">
            {showKinds ? <p className="text-xs font-medium text-muted-foreground">{`${t(kind)} (${list.length})`}</p> : null}
            <ul className="space-y-1">
              {list.map((file, idx) => <FileRow key={file.id} file={file} index={idx} {...actions} />)}
            </ul>
          </div>
        ))}
    </div>
  );
}
