"use client";

import * as React from "react";
import { Archive, ChevronDown, ChevronUp, FileCheck2, Info, ListTodo, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { DOCUMENT_STATUS_CONFIG } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusBand } from "@/components/ui/status-band";
import { TONE_FILL } from "@/components/ui/tone";
import { cn } from "@/lib/utils";
import type { ChecklistDocumentItem, ChecklistGroup, DocumentTypeOption, OnePerYearTypeOption } from "../types";
import { AddStudentDocumentDialog } from "./add-student-document-dialog";
import { AddYearDialog } from "./add-year-dialog";
import { AdjustStudentDocumentDialog } from "./adjust-student-document-dialog";
import { FilePreviewDialog, RejectDocumentDialog } from "./document-dialogs";
import { DocumentRow, type DocumentRowProps } from "./document-row";
import type { useChecklistActions } from "./use-checklist-actions";

/** Full-width band: is this file complete, and if not, what is missing. */
export function ChecklistBand({
  isArchived,
  isComplete,
  hasNoItems,
  missingCount,
}: {
  isArchived: boolean;
  isComplete: boolean;
  hasNoItems?: boolean;
  missingCount: number;
}) {
  const t = useTranslations("documents.checklist");
  const tFile = useTranslations("statuses.file");
  if (isArchived) return <StatusBand tone="neutral" icon={Archive} label={tFile("archived")} />;
  if (hasNoItems) return <StatusBand tone="info" icon={Info} label={t("directApplicationBand")} />;
  if (isComplete) return <StatusBand tone="success" icon={FileCheck2} label={tFile("completed")} />;
  return (
    <StatusBand tone="warning" icon={ListTodo} label={t("toComplete")}>
      {missingCount > 0 ? <p className="font-semibold tabular-nums">{t("missingSummary", { count: missingCount })}</p> : null}
    </StatusBand>
  );
}

/** At-a-glance status breakdown pills across workflow steps. */
export function ChecklistStepPills({ groups }: { groups: ChecklistGroup[] }) {
  const t = useTranslations("documents.groups");
  if (groups.length <= 1) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {groups.map((g) => {
        const { tone, icon: Icon } = DOCUMENT_STATUS_CONFIG[g.status];
        return (
          <span
            key={g.status}
            className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", TONE_FILL[tone])}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t(`${g.status}.title`)}</span>
            <span className="font-semibold tabular-nums">{g.items.length}</span>
          </span>
        );
      })}
    </div>
  );
}

export function ChecklistHeader({
  eyebrow,
  title,
  description,
  actions,
  canAddYear,
  onOpenAddYear,
  canAddDoc,
  onOpenAddDoc,
  children,
}: {
  eyebrow?: React.ReactNode;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  canAddYear: boolean;
  onOpenAddYear: () => void;
  canAddDoc?: boolean;
  onOpenAddDoc?: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations("documents");
  return (
    <div className="space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          {eyebrow ? <div className="text-sm text-muted-foreground">{eyebrow}</div> : null}
          <h3 className="text-lg font-semibold leading-snug text-foreground">{title ?? t("checklist.title")}</h3>
          {description ? <p className="max-w-prose text-sm text-muted-foreground">{description}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canAddDoc && onOpenAddDoc ? (
            <Button type="button" size="sm" variant="outline" data-testid="open-add-student-doc" onClick={onOpenAddDoc}>
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{t("actions.addDocument")}</span>
            </Button>
          ) : null}
          {canAddYear ? (
            <Button type="button" size="sm" variant="outline" onClick={onOpenAddYear}>
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{t("actions.addYear")}</span>
            </Button>
          ) : null}
          {actions}
        </div>
      </div>
      {children}
    </div>
  );
}

/** One step of the work: every document waiting for the same thing, and what that thing is. */
export function ChecklistGroupSection({ group, rowProps }: { group: ChecklistGroup; rowProps: (item: ChecklistDocumentItem) => DocumentRowProps }) {
  const t = useTranslations("documents.groups");
  const tChecklist = useTranslations("documents.checklist");
  const id = React.useId();
  const [collapsed, setCollapsed] = React.useState(false);
  const { tone, icon: Icon } = DOCUMENT_STATUS_CONFIG[group.status];
  const canToggle = group.status === "validated" && group.items.length >= 2;

  return (
    <section aria-labelledby={id} className="border-t border-border">
      <div className={cn("flex items-center justify-between gap-3 bg-surface-subtle px-4 py-3 sm:px-6", !collapsed && "border-b border-border")}>
        <div className="flex min-w-0 items-center gap-3">
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-control border", TONE_FILL[tone])}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 id={id} className="text-sm font-semibold text-foreground">
              {t(`${group.status}.title`)} <span className="font-normal tabular-nums text-muted-foreground">({group.items.length})</span>
            </h4>
            <p className="text-xs text-muted-foreground">{t(`${group.status}.hint`)}</p>
          </div>
        </div>
        {canToggle ? (
          <Button type="button" variant="ghost" size="sm" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
            {collapsed ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronUp className="size-3.5" aria-hidden="true" />}
            <span>{tChecklist(collapsed ? "showValidated" : "hideValidated", { count: group.items.length })}</span>
          </Button>
        ) : null}
      </div>
      {!collapsed ? (
        <ul className="divide-y divide-border">
          {group.items.map((item) => <DocumentRow key={item.id} {...rowProps(item)} />)}
        </ul>
      ) : null}
    </section>
  );
}

function ChecklistExtraDialogs({
  actions,
  studentFileId,
  onePerYearTypes,
  allDocumentTypes,
  isAdmin,
}: {
  actions: ReturnType<typeof useChecklistActions>;
  studentFileId?: string;
  onePerYearTypes?: OnePerYearTypeOption[];
  allDocumentTypes?: DocumentTypeOption[];
  isAdmin?: boolean;
}) {
  return (
    <>
      {studentFileId && onePerYearTypes?.length ? (
        <AddYearDialog open={actions.addYearOpen} types={onePerYearTypes} pending={actions.addingYear} onOpenChange={actions.setAddYearOpen} onConfirm={(typeId, yearLabel) => void actions.handleAddYear(studentFileId, typeId, yearLabel)} />
      ) : null}
      {studentFileId && allDocumentTypes?.length ? (
        <AddStudentDocumentDialog open={actions.addDocOpen} studentFileId={studentFileId} documentTypes={allDocumentTypes} isAdmin={Boolean(isAdmin)} onOpenChange={actions.setAddDocOpen} />
      ) : null}
      <AdjustStudentDocumentDialog item={actions.adjustTarget} onClose={() => actions.setAdjustTarget(null)} />
    </>
  );
}

export function ChecklistDialogs(props: {
  actions: ReturnType<typeof useChecklistActions>;
  studentFileId?: string;
  onePerYearTypes?: OnePerYearTypeOption[];
  allDocumentTypes?: DocumentTypeOption[];
  isAdmin?: boolean;
}) {
  const t = useTranslations("documents");
  const { actions } = props;
  const { rejectTarget, removeTarget, previewTarget } = actions;

  return (
    <>
      <RejectDocumentDialog
        open={rejectTarget !== null}
        documentName={rejectTarget?.documentName ?? ""}
        pending={rejectTarget !== null && actions.busyDocId === rejectTarget.id}
        onOpenChange={(open) => { if (!open) actions.setRejectTarget(null); }}
        onConfirm={(reason, visibleToStudent) => {
          if (rejectTarget) void actions.handleStatusChange(rejectTarget.id, "rejected", reason, visibleToStudent);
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
      <ChecklistExtraDialogs {...props} />
    </>
  );
}
