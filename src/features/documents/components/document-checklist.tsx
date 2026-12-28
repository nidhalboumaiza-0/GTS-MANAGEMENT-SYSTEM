"use client";

import * as React from "react";
import { FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { groupChecklistItems } from "../schemas";
import type { ChecklistDocumentItem, OnePerYearTypeOption, StudentFileStatus } from "../types";
import { ChecklistBand, ChecklistDialogs, ChecklistGroupSection, ChecklistHeader, ChecklistStepPills } from "./checklist-sections";
import type { DocumentRowProps } from "./document-row";
import { useChecklistActions } from "./use-checklist-actions";
import { useDocumentUpload } from "./use-document-upload";

interface DocumentChecklistProps {
  id?: string;
  /** Small line above the title, such as the country of a visa. */
  eyebrow?: React.ReactNode;
  title?: string;
  description?: string;
  /** Buttons that act on the whole file. */
  actions?: React.ReactNode;
  /** Facts about the file, shown between the title and the documents. */
  facts?: React.ReactNode;
  fileStatus?: StudentFileStatus;
  studentFileId?: string;
  onePerYearTypes?: OnePerYearTypeOption[];
  /** Always offer the "Add year" button even when no yearly transcript is in the list yet. */
  allowAddYear?: boolean;
  items: ChecklistDocumentItem[];
  canEdit: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}

function ChecklistBody({
  items,
  canEdit,
  actions,
  emptyTitle,
  emptyDescription,
}: Pick<DocumentChecklistProps, "items" | "canEdit" | "emptyTitle" | "emptyDescription"> & {
  actions: ReturnType<typeof useChecklistActions>;
}) {
  const t = useTranslations("documents");
  const upload = useDocumentUpload();
  if (items.length === 0) {
    return (
      <div className="px-4 pb-5 sm:px-6">
        <EmptyState
          icon={<FileText className="size-5" aria-hidden="true" />}
          title={emptyTitle ?? t("checklist.emptyTitle")}
          description={emptyDescription ?? t("checklist.emptyDescription")}
        />
      </div>
    );
  }

  const rowProps = (item: ChecklistDocumentItem): DocumentRowProps => ({
    item,
    canEdit,
    busyDocId: actions.busyDocId,
    busyFileId: actions.busyFileId,
    uploadProgress: upload.progress,
    uploadError: upload.errorByDoc[item.id],
    onUpload: (docId, files, kind) => void upload.uploadFiles({ studentDocumentId: docId, fileList: files, kind }),
    onChangeStatus: (docId, target) => void actions.handleStatusChange(docId, target),
    onRequestReject: actions.setRejectTarget,
    onReuse: (targetId, sourceId) => void actions.handleReuse(targetId, sourceId),
    onPreview: (file) => void actions.handleSignedAccess(file, "preview"),
    onDownload: (file) => void actions.handleSignedAccess(file, "download"),
    onReplace: (file, files) => void upload.uploadFiles({ studentDocumentId: file.studentDocumentId, fileList: files, kind: file.kind, replaceFileId: file.id }),
    onRequestRemove: actions.setRemoveTarget,
  });

  return groupChecklistItems(items).map((group) => <ChecklistGroupSection key={group.status} group={group} rowProps={rowProps} />);
}

function canShowAddYearButton(props: DocumentChecklistProps): boolean {
  if (!props.canEdit || !props.studentFileId || !props.onePerYearTypes?.length) return false;
  if (props.allowAddYear) return true;
  const yearTypeIds = new Set(props.onePerYearTypes.map((opt) => opt.id));
  return props.items.some((i) => yearTypeIds.has(i.documentTypeId));
}

/** One file (application, visa or scholarship): its state, its facts, then its documents by next step. */
export function DocumentChecklist(props: DocumentChecklistProps) {
  const t = useTranslations("documents");
  const actions = useChecklistActions();

  const groups = React.useMemo(() => groupChecklistItems(props.items), [props.items]);
  const requiredItems = props.items.filter((i) => i.isRequired);
  const validatedCount = requiredItems.filter((i) => i.status === "validated").length;
  const isComplete = requiredItems.length > 0 && validatedCount === requiredItems.length;
  const showAddYear = canShowAddYearButton(props);

  return (
    <Card id={props.id} className="scroll-mt-20 overflow-hidden">
      <ChecklistBand
        isArchived={props.fileStatus === "archived"}
        isComplete={isComplete}
        hasNoItems={props.items.length === 0}
        missingCount={requiredItems.filter((i) => i.status === "missing").length}
      />
      <ChecklistHeader
        eyebrow={props.eyebrow}
        title={props.title}
        description={props.description}
        actions={props.actions}
        canAddYear={showAddYear}
        onOpenAddYear={() => actions.setAddYearOpen(true)}
      >
        {props.facts}
        {requiredItems.length > 0 ? (
          <ProgressBar value={validatedCount} max={requiredItems.length} tone={isComplete ? "success" : "primary"} label={t("checklist.progressLabel")} />
        ) : null}
        <ChecklistStepPills groups={groups} />
        {props.canEdit && !isComplete && props.items.length > 0 ? (
          <p className="text-xs text-muted-foreground pointer-coarse:hidden">{t("upload.dropHint")}</p>
        ) : null}
      </ChecklistHeader>
      <ChecklistBody items={props.items} canEdit={props.canEdit} actions={actions} emptyTitle={props.emptyTitle} emptyDescription={props.emptyDescription} />
      <ChecklistDialogs actions={actions} studentFileId={props.studentFileId} onePerYearTypes={props.onePerYearTypes} />
    </Card>
  );
}
