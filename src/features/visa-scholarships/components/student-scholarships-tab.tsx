"use client";

import * as React from "react";
import { Award, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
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
import type { ScholarshipCatalogItem, StudentFileRecord } from "../types";
import { AddScholarshipFileDialog } from "./add-scholarship-file-dialog";
import { useStudentFileDelete } from "./use-student-file-delete";

interface StudentScholarshipsTabProps {
  studentId: string;
  studentCountryId: string;
  studentLevelCode: string;
  studentDesiredFieldId: string | null;
  canEdit: boolean;
  scholarshipFiles: StudentFileRecord[];
  availableScholarships: ScholarshipCatalogItem[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
  onePerYearTypes: OnePerYearTypeOption[];
}

function ScholarshipsTabHeader({
  canEdit,
  isEmpty,
  onOpenAdd,
}: {
  canEdit: boolean;
  isEmpty: boolean;
  onOpenAdd: () => void;
}) {
  const t = useTranslations("visaScholarships");
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>{t("studentScholarships.title")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("studentScholarships.subtitle")}</p>
        </div>
        {canEdit ? (
          <Button type="button" size="sm" onClick={onOpenAdd} data-testid="open-add-scholarship-file">
            <Plus className="size-4" aria-hidden="true" />
            <span>{t("studentScholarships.addButton")}</span>
          </Button>
        ) : null}
      </CardHeader>
      {isEmpty ? (
        <CardContent>
          <EmptyState icon={<Award className="size-5" aria-hidden="true" />} title={t("studentScholarships.emptyTitle")} description={t("studentScholarships.emptyDescription")} />
        </CardContent>
      ) : null}
    </Card>
  );
}

function ScholarshipFileItemSection({
  sf,
  canEdit,
  items,
  onePerYearTypes,
  onDelete,
}: {
  sf: StudentFileRecord;
  canEdit: boolean;
  items: ChecklistDocumentItem[];
  onePerYearTypes: OnePerYearTypeOption[];
  onDelete: () => void;
}) {
  const t = useTranslations("visaScholarships");
  return (
    <div className="space-y-2" data-testid={`scholarship-file-${sf.scholarshipId ?? sf.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
          {sf.countryCode && sf.countryName ? <CountryLabel code={sf.countryCode} name={sf.countryName} size="sm" /> : null}
          <span>{sf.scholarshipName}</span>
          {sf.scholarshipProvider ? <Badge tone="neutral">{sf.scholarshipProvider}</Badge> : null}
          {sf.url ? (
            <a href={sf.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <ExternalLink className="size-3" aria-hidden="true" />
              <span>{t("actions.officialPage")}</span>
            </a>
          ) : null}
        </div>
        {canEdit ? (
          <Button type="button" variant="ghost" size="sm" onClick={onDelete}>
            <Trash2 className="size-3.5" aria-hidden="true" />
            <span>{t("actions.deleteFile")}</span>
          </Button>
        ) : null}
      </div>
      <DocumentChecklist
        title={sf.scholarshipName ?? t("studentScholarships.title")}
        description={sf.deadlineText ?? undefined}
        fileStatus={sf.status}
        studentFileId={sf.id}
        onePerYearTypes={onePerYearTypes}
        items={items}
        canEdit={canEdit}
        emptyTitle={t("scholarships.noSpecificDocs")}
        emptyDescription={t("studentScholarships.noDocsDescription")}
      />
    </div>
  );
}

export function StudentScholarshipsTab(props: StudentScholarshipsTabProps) {
  const t = useTranslations("visaScholarships");
  const [addOpen, setAddOpen] = React.useState(false);
  const del = useStudentFileDelete(props.studentId);
  const existingIds = React.useMemo(
    () => new Set(props.scholarshipFiles.map((f) => f.scholarshipId).filter(Boolean) as string[]),
    [props.scholarshipFiles],
  );

  return (
    <div className="space-y-4">
      <ScholarshipsTabHeader canEdit={props.canEdit} isEmpty={props.scholarshipFiles.length === 0} onOpenAdd={() => setAddOpen(true)} />
      {props.scholarshipFiles.map((sf) => (
        <ScholarshipFileItemSection key={sf.id} sf={sf} canEdit={props.canEdit} items={props.itemsByFileId[sf.id] ?? []} onePerYearTypes={props.onePerYearTypes} onDelete={() => del.setDeleteTarget(sf)} />
      ))}
      <AddScholarshipFileDialog open={addOpen} studentId={props.studentId} studentCountryId={props.studentCountryId} studentLevelCode={props.studentLevelCode} studentDesiredFieldId={props.studentDesiredFieldId} existingScholarshipIds={existingIds} availableScholarships={props.availableScholarships} onOpenChange={setAddOpen} />
      <ConfirmDialog open={del.deleteTarget !== null} onOpenChange={(o) => { if (!o) del.setDeleteTarget(null); }} title={t("dialogs.deleteFile.title")} description={t("dialogs.deleteFile.description")} confirmLabel={t("actions.deleteFile")} pending={del.deleting} onConfirm={() => void del.confirmDelete()} />
    </div>
  );
}
