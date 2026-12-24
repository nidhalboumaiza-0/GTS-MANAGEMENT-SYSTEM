"use client";

import * as React from "react";
import { AlertCircle, Clock, CopyCheck, Languages, Lock, ScanSearch } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, DocumentStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PassportReadDialog } from "@/features/pdf-forms";
import type {
  ChecklistDocumentItem,
  ChecklistTargetStatus,
  DocumentFileItem,
  DocumentFileKind,
} from "../types";
import { DocumentFileList } from "./document-file-list";
import { DocumentStatusActions } from "./document-status-actions";
import { DocumentUploadControls } from "./document-upload-controls";
import type { UploadProgressState } from "./use-document-upload";

interface DocumentChecklistItemCardProps {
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
}

function ItemMetaBadges({ item }: { item: ChecklistDocumentItem }) {
  const t = useTranslations("documents");
  const format = useFormatter();
  const hasReused = item.files.some((f) => Boolean(f.reusedFromFileId));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DocumentStatusBadge status={item.status} />
      {item.yearLabel ? <Badge tone="info">{item.yearLabel}</Badge> : null}
      {!item.isRequired ? <Badge tone="neutral">{t("badges.optional")}</Badge> : null}
      {item.isSensitive ? (
        <Badge tone="warning">
          <Lock className="size-3.5" aria-hidden="true" />
          <span>{t("badges.sensitive")}</span>
        </Badge>
      ) : null}
      {hasReused ? (
        <Badge tone="success">
          <CopyCheck className="size-3.5" aria-hidden="true" />
          <span>{t("badges.reused")}</span>
        </Badge>
      ) : null}
      {item.needsTranslation ? (
        <Badge tone="info">
          <Languages className="size-3.5" aria-hidden="true" />
          <span>{t("badges.translationNeeded")}</span>
        </Badge>
      ) : null}
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Clock className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          {t("checklist.sinceDate", {
            date: format.dateTime(new Date(item.statusChangedAt), {
              dateStyle: "medium",
              timeZone: "Africa/Tunis",
            }),
          })}
        </span>
      </span>
    </div>
  );
}

function RejectionReasonBanner({ reason }: { reason: string | null }) {
  const t = useTranslations("documents");
  if (!reason) return null;

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-control border border-danger-border bg-danger-bg p-2.5 text-xs text-danger-fg"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>
        <span className="font-semibold">{t("checklist.rejectionReasonLabel")}: </span>
        <span>{reason}</span>
      </div>
    </div>
  );
}

function ItemHeaderRow({
  item,
  canEdit,
  isBusy,
  onChangeStatus,
  onRequestReject,
}: {
  item: ChecklistDocumentItem;
  canEdit: boolean;
  isBusy: boolean;
  onChangeStatus: (studentDocumentId: string, targetStatus: Exclude<ChecklistTargetStatus, "rejected">) => void;
  onRequestReject: (item: ChecklistDocumentItem) => void;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-1.5">
        <h4 className="text-sm font-semibold text-foreground">
          {item.yearLabel ? `${item.documentName} — ${item.yearLabel}` : item.documentName}
        </h4>
        <ItemMetaBadges item={item} />
      </div>
      <DocumentStatusActions
        item={item}
        canEdit={canEdit}
        busy={isBusy}
        onChangeStatus={onChangeStatus}
        onRequestReject={onRequestReject}
      />
    </div>
  );
}

function ReuseExistingDocBanner({
  item,
  isBusy,
  onReuse,
}: {
  item: ChecklistDocumentItem;
  isBusy: boolean;
  onReuse: (targetDocId: string, sourceDocId: string) => void;
}) {
  const t = useTranslations("documents");
  if (!item.reusableFrom || item.files.length > 0) return null;
  const src = item.reusableFrom;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary-border bg-primary-subtle p-2.5 text-xs">
      <span className="text-foreground">
        {t("hints.reuseAvailable", { count: src.fileCount })}
      </span>
      <Button
        type="button"
        size="sm"
        variant="default"
        disabled={isBusy}
        data-testid={`reuse-doc-${item.documentCode}`}
        onClick={() => onReuse(item.id, src.sourceDocumentId)}
      >
        <CopyCheck className="size-3.5" aria-hidden="true" />
        <span>{t("actions.reuse")}</span>
      </Button>
    </div>
  );
}

const READABLE_ID_CODES = new Set(["passport", "id_card", "cin", "national_id"]);

function PassportReadButton({ item, canEdit }: { item: ChecklistDocumentItem; canEdit: boolean }) {
  const tPdf = useTranslations("pdfForms.passportRead");
  const [readOpen, setReadOpen] = React.useState(false);
  const file = canEdit && READABLE_ID_CODES.has(item.documentCode)
    ? item.files.find((f) => ["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(f.mimeType))
    : undefined;
  if (!file) return null;
  return (
    <div className="flex flex-wrap justify-end">
      <Button type="button" size="sm" variant="outline" onClick={() => setReadOpen(true)}>
        <ScanSearch className="size-3.5" aria-hidden="true" />
        <span>{tPdf("openButton")}</span>
      </Button>
      <PassportReadDialog open={readOpen} onOpenChange={setReadOpen} studentId={file.studentId} storagePath={file.storagePath} mediaType={file.mimeType as "application/pdf" | "image/jpeg" | "image/png" | "image/webp"} docCode={item.documentCode as "passport" | "id_card" | "cin" | "national_id"} />
    </div>
  );
}

export function DocumentChecklistItemCard(props: DocumentChecklistItemCardProps) {
  const { item } = props;
  const isBusy = props.busyDocId === item.id || props.uploadProgress?.studentDocumentId === item.id;

  return (
    <li data-testid={`checklist-doc-${item.documentCode}`}>
      <Card>
        <CardContent className="space-y-3 pt-4">
          <ItemHeaderRow item={item} canEdit={props.canEdit} isBusy={isBusy} onChangeStatus={props.onChangeStatus} onRequestReject={props.onRequestReject} />
          <PassportReadButton item={item} canEdit={props.canEdit} />
          {item.status === "rejected" ? <RejectionReasonBanner reason={item.rejectionReason} /> : null}
          {props.canEdit ? (
            <>
              <ReuseExistingDocBanner item={item} isBusy={isBusy} onReuse={props.onReuse} />
              <DocumentUploadControls
                studentDocumentId={item.id}
                documentName={item.documentName}
                status={item.status}
                needsTranslation={item.needsTranslation}
                disabled={isBusy}
                progress={props.uploadProgress}
                errorMessage={props.uploadError}
                onUpload={(files, kind) => props.onUpload(item.id, files, kind)}
              />
            </>
          ) : null}
          <DocumentFileList
            files={item.files}
            needsTranslation={item.needsTranslation}
            canEdit={props.canEdit}
            busyFileId={props.busyFileId}
            onPreview={props.onPreview}
            onDownload={props.onDownload}
            onReplace={props.onReplace}
            onRequestRemove={props.onRequestRemove}
          />
        </CardContent>
      </Card>
    </li>
  );
}
