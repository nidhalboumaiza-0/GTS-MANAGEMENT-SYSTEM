"use client";

import * as React from "react";
import { AlertCircle, CopyCheck, Languages, Lock, ScanSearch, SlidersHorizontal } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { DOCUMENT_STATUS_CONFIG } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TONE_TEXT } from "@/components/ui/tone";
import { PassportReadDialog } from "@/features/pdf-forms";
import { cn } from "@/lib/utils";
import { getAllowedStatusActions } from "../schemas";
import type { ChecklistDocumentItem, ChecklistTargetStatus, DocumentFileItem, DocumentFileKind } from "../types";
import { DocumentFileList } from "./document-file-list";
import { DocumentStatusActions } from "./document-status-actions";
import { DocumentUploadButtons, getPrimaryFileKind, UploadFeedback } from "./document-upload-controls";
import type { UploadProgressState } from "./use-document-upload";

export interface DocumentRowProps {
  item: ChecklistDocumentItem;
  canEdit: boolean;
  busyDocId: string | null;
  busyFileId: string | null;
  uploadProgress: UploadProgressState | null;
  uploadError?: string;
  onUpload: (studentDocumentId: string, files: FileList | File[] | null, kind: DocumentFileKind) => void;
  onChangeStatus: (studentDocumentId: string, targetStatus: Exclude<ChecklistTargetStatus, "rejected">) => void;
  onRequestReject: (item: ChecklistDocumentItem) => void;
  onReuse: (targetDocId: string, sourceDocId: string) => void;
  onPreview: (file: DocumentFileItem) => void;
  onDownload: (file: DocumentFileItem) => void;
  onReplace: (file: DocumentFileItem, newFiles: FileList | null) => void;
  onRequestRemove: (file: DocumentFileItem) => void;
  onRequestAdjust?: (item: ChecklistDocumentItem) => void;
}

function MetaTag({ icon: Icon, children }: { icon?: typeof Lock; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  );
}

function OptionalOriginBadges({ item }: { item: ChecklistDocumentItem }) {
  const t = useTranslations("documents.badges");
  const isFromList = Boolean(item.origin && item.origin !== "manual");
  return (
    <>
      {!item.isRequired && isFromList ? <MetaTag>{t("noLongerAsked")}</MetaTag> : null}
      {!item.isRequired && !isFromList ? <MetaTag>{t("optional")}</MetaTag> : null}
      {item.origin === "base" ? <MetaTag>{t("base")}</MetaTag> : null}
      {item.origin === "manual" ? <MetaTag>{t("manual")}</MetaTag> : null}
    </>
  );
}

function RowMeta({ item }: { item: ChecklistDocumentItem }) {
  const t = useTranslations("documents");
  const tStatus = useTranslations("statuses.document");
  const format = useFormatter();
  const { tone, icon: StatusIcon } = DOCUMENT_STATUS_CONFIG[item.status];
  const since = format.dateTime(new Date(item.statusChangedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" });

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground empty:hidden">
      {item.status !== "missing" ? (
        <span className={cn("inline-flex items-center gap-1 font-medium", TONE_TEXT[tone])}>
          <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{tStatus(item.status)}</span>
        </span>
      ) : null}
      {item.status !== "missing" ? <span>{t("checklist.sinceDate", { date: since })}</span> : null}
      <OptionalOriginBadges item={item} />
      {item.needsTranslation ? <MetaTag icon={Languages}>{t("badges.translationNeeded")}</MetaTag> : null}
      {item.isSensitive ? <MetaTag icon={Lock}>{t("badges.sensitive")}</MetaTag> : null}
      {item.files.some((f) => Boolean(f.reusedFromFileId)) ? <MetaTag icon={CopyCheck}>{t("badges.reused")}</MetaTag> : null}
    </div>
  );
}

function RowHint({ item, canEdit }: { item: ChecklistDocumentItem; canEdit: boolean }) {
  const t = useTranslations("documents");
  if (item.status === "rejected" && item.rejectionReason) {
    return (
      <p className="flex max-w-prose items-start gap-2 rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span><span className="font-semibold">{t("checklist.rejectionReasonLabel")}: </span>{item.rejectionReason}</span>
      </p>
    );
  }
  if (canEdit && item.reusableFrom && item.files.length === 0) {
    return <p className="text-xs text-foreground">{t("hints.reuseAvailable", { count: item.reusableFrom.fileCount })}</p>;
  }
  if (canEdit && item.status === "received" && getAllowedStatusActions(item).missingTranslationToValidate) {
    return <p className="text-xs text-muted-foreground">{t("hints.translationRequiredBeforeValidate")}</p>;
  }
  return null;
}

function ReuseButton({ item, disabled, onReuse }: { item: ChecklistDocumentItem; disabled: boolean; onReuse: DocumentRowProps["onReuse"] }) {
  const t = useTranslations("documents");
  const source = item.reusableFrom;
  if (!source || item.files.length > 0) return null;
  return (
    <Button type="button" size="sm" disabled={disabled} data-testid={`reuse-doc-${item.documentCode}`} onClick={() => onReuse(item.id, source.sourceDocumentId)}>
      <CopyCheck className="size-3.5" aria-hidden="true" />
      <span>{t("actions.reuse")}</span>
    </Button>
  );
}

const READABLE_ID_CODES = new Set(["passport", "id_card", "cin", "national_id"]);
const READABLE_ID_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

function PassportReadButton({ item }: { item: ChecklistDocumentItem }) {
  const tPdf = useTranslations("pdfForms.passportRead");
  const [readOpen, setReadOpen] = React.useState(false);
  const file = READABLE_ID_CODES.has(item.documentCode)
    ? item.files.find((f) => READABLE_ID_MIME_TYPES.includes(f.mimeType))
    : undefined;
  if (!file) return null;
  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setReadOpen(true)}>
        <ScanSearch className="size-3.5" aria-hidden="true" />
        <span>{tPdf("openButton")}</span>
      </Button>
      <PassportReadDialog open={readOpen} onOpenChange={setReadOpen} documentFileId={file.id} studentId={file.studentId} />
    </>
  );
}

function RowActions(p: DocumentRowProps & { isBusy: boolean }) {
  const t = useTranslations("documents");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <PassportReadButton item={p.item} />
      <DocumentUploadButtons item={p.item} disabled={p.isBusy} onUpload={(files, kind) => p.onUpload(p.item.id, files, kind)} />
      <ReuseButton item={p.item} disabled={p.isBusy} onReuse={p.onReuse} />
      <DocumentStatusActions item={p.item} busy={p.isBusy} onChangeStatus={p.onChangeStatus} onRequestReject={p.onRequestReject} />
      {p.onRequestAdjust ? (
        <Button type="button" size="sm" variant="ghost" disabled={p.isBusy} data-testid={`adjust-doc-${p.item.documentCode}`} onClick={() => p.onRequestAdjust?.(p.item)}>
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          <span>{t("actions.adjust")}</span>
        </Button>
      ) : null}
    </div>
  );
}

/** Lets a file be dropped anywhere on the row of its document. */
function useRowDrop(enabled: boolean, onDropFiles: (files: FileList) => void) {
  const [dragging, setDragging] = React.useState(false);
  if (!enabled) return { dragging: false, handlers: {} };
  return {
    dragging,
    handlers: {
      onDragOver: (e: React.DragEvent) => { e.preventDefault(); setDragging(true); },
      onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); },
      onDrop: (e: React.DragEvent) => { e.preventDefault(); setDragging(false); onDropFiles(e.dataTransfer.files); },
    },
  };
}

export function DocumentRow(props: DocumentRowProps) {
  const { item, canEdit } = props;
  const progress = props.uploadProgress?.studentDocumentId === item.id ? props.uploadProgress : null;
  const isBusy = props.busyDocId === item.id || progress !== null;
  const drop = useRowDrop(canEdit && !isBusy, (files) => props.onUpload(item.id, files, getPrimaryFileKind(item.status)));

  return (
    <li
      data-testid={`checklist-doc-${item.documentCode}`}
      data-slot="document-dropzone"
      className={cn("space-y-2 px-4 py-3 transition-colors duration-fast sm:px-6", drop.dragging && "bg-primary-subtle")}
      {...drop.handlers}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-44 space-y-1">
          <h5 className="text-sm font-semibold text-foreground">{item.yearLabel ? `${item.documentName} (${item.yearLabel})` : item.documentName}</h5>
          <RowMeta item={item} />
          {item.note ? <p dir="auto" className="text-xs text-muted-foreground">{item.note}</p> : null}
        </div>
        {canEdit ? <RowActions {...props} isBusy={isBusy} /> : null}
      </div>
      <RowHint item={item} canEdit={canEdit} />
      <UploadFeedback progress={progress} errorMessage={props.uploadError} />
      <DocumentFileList
        files={item.files}
        canEdit={canEdit}
        busyFileId={props.busyFileId}
        onPreview={props.onPreview}
        onDownload={props.onDownload}
        onReplace={props.onReplace}
        onRequestRemove={props.onRequestRemove}
      />
    </li>
  );
}
