"use client";

import * as React from "react";
import { BookOpen, FilePlus2, Stamp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { TabHeading } from "@/components/ui/tab-heading";
import {
  DocumentChecklist,
  type ChecklistDocumentItem,
  type OnePerYearTypeOption,
} from "@/features/documents";
import { Link } from "@/i18n/navigation";
import type { StudentFileRecord, VisaTypeOption } from "../types";
import { CreateVisaFileDialog } from "./create-visa-file-dialog";
import { DeleteFileButton } from "./delete-file-button";
import { useStudentFileDelete } from "./use-student-file-delete";

interface StudentVisaTabProps {
  studentId: string;
  studentCountryId: string;
  studentCountryCode: string;
  canEdit: boolean;
  visaFiles: StudentFileRecord[];
  availableVisaTypes: VisaTypeOption[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
  onePerYearTypes: OnePerYearTypeOption[];
}

/** "VLS-TS étudiant (long-stay visa…)" reads better as a title and a line under it. */
function splitVisaName(name: string): { title: string; detail?: string } {
  const match = /^(.+?)\s*\((.+)\)$/.exec(name);
  return match?.[1] ? { title: match[1], detail: match[2] } : { title: name };
}

function VisaFilePanel({
  vf,
  canEdit,
  items,
  onePerYearTypes,
  onDelete,
}: {
  vf: StudentFileRecord;
  canEdit: boolean;
  items: ChecklistDocumentItem[];
  onePerYearTypes: OnePerYearTypeOption[];
  onDelete: () => void;
}) {
  const t = useTranslations("visaScholarships");
  const { title, detail } = splitVisaName(vf.visaName || t(`visaTypes.${vf.visaType ?? ""}`, { defaultValue: vf.visaType ?? "" }));

  return (
    <div data-testid={`visa-file-${vf.visaType ?? vf.id}`}>
      <DocumentChecklist
        eyebrow={vf.countryCode && vf.countryName ? <CountryLabel code={vf.countryCode} name={vf.countryName} size="sm" /> : null}
        title={title}
        description={detail}
        actions={canEdit ? <DeleteFileButton onClick={onDelete} /> : null}
        fileStatus={vf.status}
        studentFileId={vf.id}
        onePerYearTypes={onePerYearTypes}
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
      {props.visaFiles.length === 0 ? (
        <EmptyState icon={<Stamp className="size-5" aria-hidden="true" />} title={t("studentVisa.emptyTitle")} description={t("studentVisa.emptyDescription")} />
      ) : null}
      {props.visaFiles.map((vf) => (
        <VisaFilePanel key={vf.id} vf={vf} canEdit={props.canEdit} items={props.itemsByFileId[vf.id] ?? []} onePerYearTypes={props.onePerYearTypes} onDelete={() => del.setDeleteTarget(vf)} />
      ))}
      <CreateVisaFileDialog open={createOpen} studentId={props.studentId} defaultCountryId={props.studentCountryId} existingVisaTypeIds={existingIds} availableVisaTypes={props.availableVisaTypes} onOpenChange={setCreateOpen} />
      <ConfirmDialog open={del.deleteTarget !== null} onOpenChange={(o) => { if (!o) del.setDeleteTarget(null); }} title={t("dialogs.deleteFile.title")} description={t("dialogs.deleteFile.description")} confirmLabel={t("actions.deleteFile")} pending={del.deleting} onConfirm={() => void del.confirmDelete()} />
    </div>
  );
}
