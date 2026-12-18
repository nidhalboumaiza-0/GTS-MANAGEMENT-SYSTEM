"use client";

import * as React from "react";
import { ExternalLink, FilePlus2, Stamp, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import {
  DocumentChecklist,
  type ChecklistDocumentItem,
  type OnePerYearTypeOption,
} from "@/features/documents";
import { Link } from "@/i18n/navigation";
import type { StudentFileRecord, VisaTypeOption } from "../types";
import { CreateVisaFileDialog } from "./create-visa-file-dialog";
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

function VisaTabHeader({
  countryCode,
  canEdit,
  isEmpty,
  onOpenCreate,
}: {
  countryCode: string;
  canEdit: boolean;
  isEmpty: boolean;
  onOpenCreate: () => void;
}) {
  const t = useTranslations("visaScholarships");
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>{t("studentVisa.title")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("studentVisa.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/universities/country/${countryCode}/visa`}>
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span>{t("studentVisa.viewCountryGuide")}</span>
            </Link>
          </Button>
          {canEdit ? (
            <Button type="button" size="sm" onClick={onOpenCreate} data-testid="open-create-visa-file">
              <FilePlus2 className="size-4" aria-hidden="true" />
              <span>{t("studentVisa.createButton")}</span>
            </Button>
          ) : null}
        </div>
      </CardHeader>
      {isEmpty ? (
        <CardContent>
          <EmptyState icon={<Stamp className="size-5" aria-hidden="true" />} title={t("studentVisa.emptyTitle")} description={t("studentVisa.emptyDescription")} />
        </CardContent>
      ) : null}
    </Card>
  );
}

function VisaFileItemSection({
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
  const title = vf.visaName || t(`visaTypes.${vf.visaType ?? ""}`, { defaultValue: vf.visaType ?? "" });

  return (
    <div className="space-y-2" data-testid={`visa-file-${vf.visaType ?? vf.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          {vf.countryCode && vf.countryName ? <CountryLabel code={vf.countryCode} name={vf.countryName} size="sm" /> : null}
          <span>·</span>
          <span>{title}</span>
        </div>
        {canEdit ? (
          <Button type="button" variant="ghost" size="sm" onClick={onDelete}>
            <Trash2 className="size-3.5" aria-hidden="true" />
            <span>{t("actions.deleteFile")}</span>
          </Button>
        ) : null}
      </div>
      <DocumentChecklist
        title={title}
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
    <div className="space-y-4">
      <VisaTabHeader countryCode={props.studentCountryCode} canEdit={props.canEdit} isEmpty={props.visaFiles.length === 0} onOpenCreate={() => setCreateOpen(true)} />
      {props.visaFiles.map((vf) => (
        <VisaFileItemSection key={vf.id} vf={vf} canEdit={props.canEdit} items={props.itemsByFileId[vf.id] ?? []} onePerYearTypes={props.onePerYearTypes} onDelete={() => del.setDeleteTarget(vf)} />
      ))}
      <CreateVisaFileDialog open={createOpen} studentId={props.studentId} defaultCountryId={props.studentCountryId} existingVisaTypeIds={existingIds} availableVisaTypes={props.availableVisaTypes} onOpenChange={setCreateOpen} />
      <ConfirmDialog open={del.deleteTarget !== null} onOpenChange={(o) => { if (!o) del.setDeleteTarget(null); }} title={t("dialogs.deleteFile.title")} description={t("dialogs.deleteFile.description")} confirmLabel={t("actions.deleteFile")} pending={del.deleting} onConfirm={() => void del.confirmDelete()} />
    </div>
  );
}
