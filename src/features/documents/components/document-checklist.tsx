"use client";

import { FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { groupChecklistItems } from "../schemas";
import type {
  ChecklistDocumentItem,
  OnePerYearTypeOption,
  StudentFileStatus,
} from "../types";
import {
  ChecklistDialogs,
  ChecklistGroupRow,
  ChecklistHeader,
  MissingDocsCallout,
} from "./checklist-sections";
import { useChecklistActions } from "./use-checklist-actions";
import { useDocumentUpload } from "./use-document-upload";

interface DocumentChecklistProps {
  title?: string;
  description?: string;
  fileStatus?: StudentFileStatus;
  studentFileId?: string;
  onePerYearTypes?: OnePerYearTypeOption[];
  items: ChecklistDocumentItem[];
  canEdit: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}

function ChecklistGroups({
  items,
  canEdit,
  actions,
  upload,
  emptyTitle,
  emptyDescription,
}: {
  items: ChecklistDocumentItem[];
  canEdit: boolean;
  actions: ReturnType<typeof useChecklistActions>;
  upload: ReturnType<typeof useDocumentUpload>;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const t = useTranslations("documents");
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<FileText className="size-5" aria-hidden="true" />}
        title={emptyTitle ?? t("checklist.emptyTitle")}
        description={emptyDescription ?? t("checklist.emptyDescription")}
      />
    );
  }

  const handleUpload = (docId: string, files: FileList | File[] | null, kind: "original" | "translation") =>
    void upload.uploadFiles({ studentDocumentId: docId, fileList: files, kind });
  const handleReplace = (file: ChecklistDocumentItem["files"][number], files: FileList | null) =>
    void upload.uploadFiles({ studentDocumentId: file.studentDocumentId, fileList: files, kind: file.kind, replaceFileId: file.id });

  return (
    <div className="space-y-6">
      {groupChecklistItems(items).map((group) => (
        <ChecklistGroupRow
          key={group.status}
          group={group}
          canEdit={canEdit}
          uploadProgress={upload.progress}
          uploadErrors={upload.errorByDoc}
          actions={actions}
          onUpload={handleUpload}
          onReplace={handleReplace}
        />
      ))}
    </div>
  );
}

export function DocumentChecklist(props: DocumentChecklistProps) {
  const t = useTranslations("documents");
  const upload = useDocumentUpload();
  const actions = useChecklistActions();

  const requiredItems = props.items.filter((i) => i.isRequired);
  const validatedCount = requiredItems.filter((i) => i.status === "validated").length;
  const missingItems = props.items.filter((i) => i.isRequired && i.status === "missing");
  const allValidated = requiredItems.length > 0 && validatedCount === requiredItems.length;
  const canAddYear = Boolean(props.canEdit && props.studentFileId && props.onePerYearTypes?.length);

  return (
    <Card>
      <ChecklistHeader
        title={props.title}
        description={props.description}
        fileStatus={props.fileStatus}
        validatedCount={validatedCount}
        requiredCount={requiredItems.length}
        canAddYear={canAddYear}
        onOpenAddYear={() => actions.setAddYearOpen(true)}
      />
      <CardContent className="space-y-5">
        <ProgressBar
          value={validatedCount}
          max={Math.max(requiredItems.length, 1)}
          tone={allValidated ? "success" : "primary"}
          label={t("checklist.progressLabel")}
        />
        <MissingDocsCallout missingItems={missingItems} />
        <ChecklistGroups
          items={props.items}
          canEdit={props.canEdit}
          actions={actions}
          upload={upload}
          emptyTitle={props.emptyTitle}
          emptyDescription={props.emptyDescription}
        />
      </CardContent>
      <ChecklistDialogs
        actions={actions}
        studentFileId={props.studentFileId}
        onePerYearTypes={props.onePerYearTypes}
      />
    </Card>
  );
}
