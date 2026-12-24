"use client";

import * as React from "react";
import { Award, ExternalLink, Landmark, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryLabel } from "@/components/ui/country-flag";
import { DetailItem, DetailList } from "@/components/ui/detail-list";
import { EmptyState } from "@/components/ui/empty-state";
import { TabHeading } from "@/components/ui/tab-heading";
import {
  DocumentChecklist,
  type ChecklistDocumentItem,
  type OnePerYearTypeOption,
} from "@/features/documents";
import type { ScholarshipCatalogItem, StudentFileRecord } from "../types";
import { AddScholarshipFileDialog } from "./add-scholarship-file-dialog";
import { DeleteFileButton } from "./delete-file-button";
import { useProviderLabel } from "./use-provider-label";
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

function ScholarshipFacts({ sf }: { sf: StudentFileRecord }) {
  const t = useTranslations("visaScholarships.studentScholarships.facts");
  const facts: Array<[string, string | null]> = [[t("deadline"), sf.deadlineText], [t("amount"), sf.amountText]];
  const known = facts.filter(([, value]) => Boolean(value));
  if (known.length === 0) return null;
  return (
    <DetailList className="lg:gap-x-10">
      {known.map(([label, value]) => <DetailItem key={label} label={label}><p dir="auto" className="max-w-prose font-normal">{value}</p></DetailItem>)}
    </DetailList>
  );
}

function ScholarshipFileActions({ sf, canEdit, onDelete }: { sf: StudentFileRecord; canEdit: boolean; onDelete: () => void }) {
  const t = useTranslations("visaScholarships");
  return (
    <>
      {sf.url ? (
        <Button asChild variant="outline" size="sm">
          <a href={sf.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
            <span>{t("actions.officialPage")}</span>
          </a>
        </Button>
      ) : null}
      {canEdit ? <DeleteFileButton onClick={onDelete} /> : null}
    </>
  );
}

function ScholarshipFilePanel({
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
  const providerLabel = useProviderLabel();
  return (
    <div data-testid={`scholarship-file-${sf.scholarshipId ?? sf.id}`}>
      <DocumentChecklist
        eyebrow={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {sf.countryCode && sf.countryName ? <CountryLabel code={sf.countryCode} name={sf.countryName} size="sm" /> : null}
            {sf.scholarshipProvider ? <span className="inline-flex items-center gap-1.5"><Landmark className="size-4 shrink-0" aria-hidden="true" />{providerLabel(sf.scholarshipProvider)}</span> : null}
          </span>
        }
        title={sf.scholarshipName ?? t("studentScholarships.title")}
        facts={<ScholarshipFacts sf={sf} />}
        actions={<ScholarshipFileActions sf={sf} canEdit={canEdit} onDelete={onDelete} />}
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
    <div className="space-y-6">
      <TabHeading
        title={t("studentScholarships.title")}
        description={t("studentScholarships.subtitle")}
        actions={
          props.canEdit ? (
            <Button type="button" size="sm" onClick={() => setAddOpen(true)} data-testid="open-add-scholarship-file">
              <Plus className="size-4" aria-hidden="true" />
              <span>{t("studentScholarships.addButton")}</span>
            </Button>
          ) : null
        }
      />
      {props.scholarshipFiles.length === 0 ? (
        <EmptyState icon={<Award className="size-5" aria-hidden="true" />} title={t("studentScholarships.emptyTitle")} description={t("studentScholarships.emptyDescription")} />
      ) : null}
      {props.scholarshipFiles.map((sf) => (
        <ScholarshipFilePanel key={sf.id} sf={sf} canEdit={props.canEdit} items={props.itemsByFileId[sf.id] ?? []} onePerYearTypes={props.onePerYearTypes} onDelete={() => del.setDeleteTarget(sf)} />
      ))}
      <AddScholarshipFileDialog open={addOpen} studentId={props.studentId} studentCountryId={props.studentCountryId} studentLevelCode={props.studentLevelCode} studentDesiredFieldId={props.studentDesiredFieldId} existingScholarshipIds={existingIds} availableScholarships={props.availableScholarships} onOpenChange={setAddOpen} />
      <ConfirmDialog open={del.deleteTarget !== null} onOpenChange={(o) => { if (!o) del.setDeleteTarget(null); }} title={t("dialogs.deleteFile.title")} description={t("dialogs.deleteFile.description")} confirmLabel={t("actions.deleteFile")} pending={del.deleting} onConfirm={() => void del.confirmDelete()} />
    </div>
  );
}
