"use client";

import { AlertCircle, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { DocumentStatusBadge, FileStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type {
  ChecklistDocumentItem,
  ChecklistGroup,
  DocumentFileItem,
  DocumentFileKind,
  OnePerYearTypeOption,
  StudentFileStatus,
} from "../types";
import { AddYearDialog } from "./add-year-dialog";
import { DocumentChecklistItemCard } from "./document-checklist-item-card";
import { FilePreviewDialog, RejectDocumentDialog } from "./document-dialogs";
import type { useChecklistActions } from "./use-checklist-actions";
import type { UploadProgressState } from "./use-document-upload";

export function MissingDocsCallout({ missingItems }: { missingItems: ChecklistDocumentItem[] }) {
  const t = useTranslations("documents");
  if (missingItems.length === 0) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 rounded-control border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg"
    >
      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
      <span className="font-semibold">
        {t("checklist.missingSummary", { count: missingItems.length })}:
      </span>
      <span>{missingItems.map((i) => i.yearLabel ? `${i.documentName} (${i.yearLabel})` : i.documentName).join(", ")}</span>
    </div>
  );
}

export function ChecklistHeader({
  title,
  description,
  fileStatus,
  validatedCount,
  requiredCount,
  canAddYear,
  onOpenAddYear,
}: {
  title?: string;
  description?: string;
  fileStatus?: StudentFileStatus;
  validatedCount: number;
  requiredCount: number;
  canAddYear?: boolean;
  onOpenAddYear?: () => void;
}) {
  const t = useTranslations("documents");
  return (
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{title ?? t("checklist.title")}</CardTitle>
            {fileStatus ? <FileStatusBadge status={fileStatus} /> : null}
          </div>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        <div className="flex items-center gap-3">
          {canAddYear && onOpenAddYear ? (
            <Button type="button" size="sm" variant="outline" onClick={onOpenAddYear}>
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{t("actions.addYear")}</span>
            </Button>
          ) : null}
          <span className="text-sm font-semibold tabular-nums text-foreground">
            {validatedCount}/{requiredCount}
          </span>
        </div>
      </div>
    </CardHeader>
  );
}

export function ChecklistGroupRow({
  group,
  canEdit,
  uploadProgress,
  uploadErrors,
  actions,
  onUpload,
  onReplace,
}: {
  group: ChecklistGroup;
  canEdit: boolean;
  uploadProgress: UploadProgressState | null;
  uploadErrors: Record<string, string>;
  actions: ReturnType<typeof useChecklistActions>;
  onUpload: (docId: string, files: FileList | File[] | null, kind: DocumentFileKind) => void;
  onReplace: (file: DocumentFileItem, files: FileList | null) => void;
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <DocumentStatusBadge status={group.status} />
        <span className="text-xs font-medium tabular-nums text-muted-foreground">
          ({group.items.length})
        </span>
      </div>
      <ul className="space-y-3">
        {group.items.map((item) => (
          <DocumentChecklistItemCard
            key={item.id}
            item={item}
            canEdit={canEdit}
            busyDocId={actions.busyDocId}
            busyFileId={actions.busyFileId}
            uploadProgress={uploadProgress}
            uploadError={uploadErrors[item.id]}
            onUpload={onUpload}
            onChangeStatus={(docId, target) => void actions.handleStatusChange(docId, target)}
            onRequestReject={actions.setRejectTarget}
            onReuse={(targetId, sourceId) => void actions.handleReuse(targetId, sourceId)}
            onPreview={(file) => void actions.handleSignedAccess(file, "preview")}
            onDownload={(file) => void actions.handleSignedAccess(file, "download")}
            onReplace={onReplace}
            onRequestRemove={actions.setRemoveTarget}
          />
        ))}
      </ul>
    </section>
  );
}

export function ChecklistDialogs({
  actions,
  studentFileId,
  onePerYearTypes,
}: {
  actions: ReturnType<typeof useChecklistActions>;
  studentFileId?: string;
  onePerYearTypes?: OnePerYearTypeOption[];
}) {
  const t = useTranslations("documents");
  const { rejectTarget, removeTarget, previewTarget } = actions;

  return (
    <>
      <RejectDocumentDialog
        open={rejectTarget !== null}
        documentName={rejectTarget?.documentName ?? ""}
        pending={rejectTarget !== null && actions.busyDocId === rejectTarget.id}
        onOpenChange={(open) => { if (!open) actions.setRejectTarget(null); }}
        onConfirm={(reason) => {
          if (rejectTarget) void actions.handleStatusChange(rejectTarget.id, "rejected", reason);
        }}
      />
      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(open) => { if (!open) actions.setRemoveTarget(null); }}
        title={t("dialogs.remove.title")}
        description={t("dialogs.remove.description")}
        confirmLabel={t("actions.remove")}
        pending={removeTarget !== null && actions.busyFileId === removeTarget.id}
        onConfirm={actions.handleConfirmRemove}
      />
      <FilePreviewDialog preview={previewTarget} onClose={() => actions.setPreviewTarget(null)} />
      {studentFileId && onePerYearTypes && onePerYearTypes.length > 0 ? (
        <AddYearDialog
          open={actions.addYearOpen}
          types={onePerYearTypes}
          pending={actions.addingYear}
          onOpenChange={actions.setAddYearOpen}
          onConfirm={(typeId, yearLabel) => void actions.handleAddYear(studentFileId, typeId, yearLabel)}
        />
      ) : null}
    </>
  );
}
