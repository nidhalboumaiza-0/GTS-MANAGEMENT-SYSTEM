"use client";

import * as React from "react";
import { BookOpen, CheckCircle2, FilePlus2, FileText, Stamp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryFlag, CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { TabHeading } from "@/components/ui/tab-heading";
import {
  DocumentChecklist,
  type ChecklistDocumentItem,
  type DocumentTypeOption,
  type OnePerYearTypeOption,
} from "@/features/documents";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { StudentFileRecord, VisaTypeOption } from "../types";
import { CreateVisaFileDialog } from "./create-visa-file-dialog";
import { DeleteFileButton } from "./delete-file-button";
import { useStudentFileDelete } from "./use-student-file-delete";

interface StudentVisaTabProps {
  studentId: string;
  studentCountryId: string;
  studentCountryCode: string;
  canEdit: boolean;
  isAdmin?: boolean;
  visaFiles: StudentFileRecord[];
  availableVisaTypes: VisaTypeOption[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
  onePerYearTypes: OnePerYearTypeOption[];
  allDocumentTypes?: DocumentTypeOption[];
}

/** "VLS-TS étudiant (long-stay visa…)" reads better as a title and a line under it. */
function splitVisaName(name: string): { title: string; detail?: string } {
  const match = /^(.+?)\s*\((.+)\)$/.exec(name);
  return match?.[1] ? { title: match[1], detail: match[2] } : { title: name };
}

function VisaFilesOverviewStrip({
  visaFiles,
  itemsByFileId,
}: {
  visaFiles: StudentFileRecord[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
}) {
  const t = useTranslations("visaScholarships");
  if (visaFiles.length < 2) return null;
  return (
    <nav aria-label={t("studentVisa.filesOverviewLabel")} className="flex flex-wrap items-center gap-2">
      {visaFiles.map((vf) => {
        const reqItems = (itemsByFileId[vf.id] ?? []).filter((i) => i.isRequired);
        const done = reqItems.filter((i) => i.status === "validated").length;
        const complete = reqItems.length > 0 && done === reqItems.length;
        const { title } = splitVisaName(vf.visaName || t(`visaTypes.${vf.visaType ?? ""}`, { defaultValue: vf.visaType ?? "" }));
        return (
          <a
            key={vf.id}
            href={`#visa-card-${vf.id}`}
            className="inline-flex min-h-touch items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-fast hover:border-primary-border hover:bg-primary-subtle sm:min-h-0"
          >
            {vf.countryCode ? <CountryFlag code={vf.countryCode} size="sm" /> : null}
            <span className="max-w-52 truncate">{title}</span>
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums", complete ? "bg-success-bg text-success-fg" : "bg-muted text-muted-foreground")}>
              {complete ? <CheckCircle2 className="size-3" aria-hidden="true" /> : null}
              <span>{`${done}/${reqItems.length}`}</span>
            </span>
          </a>
        );
      })}
    </nav>
  );
}

function VisaFilePanel({
  vf,
  canEdit,
  isAdmin,
  items,
  onePerYearTypes,
  allDocumentTypes,
  onDelete,
}: {
  vf: StudentFileRecord;
  canEdit: boolean;
  isAdmin?: boolean;
  items: ChecklistDocumentItem[];
  onePerYearTypes: OnePerYearTypeOption[];
  allDocumentTypes?: DocumentTypeOption[];
  onDelete: () => void;
}) {
  const t = useTranslations("visaScholarships");
  const { title, detail } = splitVisaName(vf.visaName || t(`visaTypes.${vf.visaType ?? ""}`, { defaultValue: vf.visaType ?? "" }));

  return (
    <div data-testid={`visa-file-${vf.visaType ?? vf.id}`}>
      <DocumentChecklist
        id={`visa-card-${vf.id}`}
        eyebrow={vf.countryCode && vf.countryName ? <CountryLabel code={vf.countryCode} name={vf.countryName} size="sm" /> : null}
        title={title}
        description={detail}
        actions={canEdit ? <DeleteFileButton onClick={onDelete} /> : null}
        fileStatus={vf.status}
        studentFileId={vf.id}
        onePerYearTypes={onePerYearTypes}
        allDocumentTypes={allDocumentTypes}
        isAdmin={isAdmin}
        items={items}
        canEdit={canEdit}
        emptyTitle={t("studentVisa.noDocsTitle")}
        emptyDescription={t("studentVisa.noDocsDescription")}
      />
    </div>
  );
}

export function StudentVisaTab(props: StudentVisaTabProps) {
  const t = useTranslations("visaScholarships");
  const [createOpen, setCreateOpen] = React.useState(false);
  const del = useStudentFileDelete(props.studentId);
  const existingIds = React.useMemo(
    () => new Set(props.visaFiles.map((f) => f.visaTypeId).filter(Boolean) as string[]),
    [props.visaFiles],
  );

  return (
    <div className="space-y-6">
      <TabHeading
        title={t("studentVisa.title")}
        description={t("studentVisa.subtitle")}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/students/${props.studentId}/forms`}>
                <FileText className="size-3.5" aria-hidden="true" />
                <span>{t("studentVisa.fillPdfForms")}</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/universities/country/${props.studentCountryCode}/visa`}>
                <BookOpen className="size-3.5" aria-hidden="true" />
                <span>{t("studentVisa.viewCountryGuide")}</span>
              </Link>
            </Button>
            {props.canEdit ? (
              <Button type="button" size="sm" onClick={() => setCreateOpen(true)} data-testid="open-create-visa-file">
                <FilePlus2 className="size-4" aria-hidden="true" />
                <span>{t("studentVisa.createButton")}</span>
              </Button>
            ) : null}
          </>
        }
      />
      <VisaFilesOverviewStrip visaFiles={props.visaFiles} itemsByFileId={props.itemsByFileId} />
      {props.visaFiles.length === 0 ? (
        <EmptyState icon={<Stamp className="size-5" aria-hidden="true" />} title={t("studentVisa.emptyTitle")} description={t("studentVisa.emptyDescription")} />
      ) : null}
      {props.visaFiles.map((vf) => (
        <VisaFilePanel key={vf.id} vf={vf} canEdit={props.canEdit} isAdmin={props.isAdmin} items={props.itemsByFileId[vf.id] ?? []} onePerYearTypes={props.onePerYearTypes} allDocumentTypes={props.allDocumentTypes} onDelete={() => del.setDeleteTarget(vf)} />
      ))}
      <CreateVisaFileDialog open={createOpen} studentId={props.studentId} defaultCountryId={props.studentCountryId} existingVisaTypeIds={existingIds} availableVisaTypes={props.availableVisaTypes} onOpenChange={setCreateOpen} />
      <ConfirmDialog open={del.deleteTarget !== null} onOpenChange={(o) => { if (!o) del.setDeleteTarget(null); }} title={t("dialogs.deleteFile.title")} description={t("dialogs.deleteFile.description")} confirmLabel={t("actions.deleteFile")} pending={del.deleting} onConfirm={() => void del.confirmDelete()} />
    </div>
  );
}
