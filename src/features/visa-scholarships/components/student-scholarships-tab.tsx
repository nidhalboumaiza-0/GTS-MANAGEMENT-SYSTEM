"use client";

import * as React from "react";
import { Award, Banknote, Calendar, CheckCircle2, ExternalLink, Info, Landmark, Plus } from "lucide-react";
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
import { cn } from "@/lib/utils";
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
  isAdmin?: boolean;
  scholarshipFiles: StudentFileRecord[];
  availableScholarships: ScholarshipCatalogItem[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
  onePerYearTypes: OnePerYearTypeOption[];
  allDocumentTypes?: DocumentTypeOption[];
}

function FactCalloutBox({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Calendar;
  label: string;
  value: string;
}) {
  const t = useTranslations("visaScholarships.studentScholarships");
  const [expanded, setExpanded] = React.useState(false);
  const isLong = value.length > 175;
  return (
    <div className="min-w-0 space-y-1.5 rounded-control border border-border bg-surface-subtle p-3">
      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <Icon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span>{label}</span>
      </p>
      <p dir="auto" className={cn("text-sm leading-relaxed text-foreground", isLong && !expanded && "line-clamp-3")}>
        {value}
      </p>
      {isLong ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t(expanded ? "readLess" : "readMore")}
        </button>
      ) : null}
    </div>
  );
}

function ScholarshipFacts({ sf }: { sf: StudentFileRecord }) {
  const t = useTranslations("visaScholarships.studentScholarships.facts");
  const facts: Array<{ icon: typeof Calendar; label: string; value: string | null }> = [
    { icon: Calendar, label: t("deadline"), value: sf.deadlineText },
    { icon: Banknote, label: t("amount"), value: sf.amountText },
  ];
  const known = facts.filter((f): f is { icon: typeof Calendar; label: string; value: string } => Boolean(f.value));
  if (known.length === 0) return null;
  return (
    <div className={cn("grid grid-cols-1 gap-3", known.length > 1 && "md:grid-cols-2")}>
      {known.map((f) => <FactCalloutBox key={f.label} icon={f.icon} label={f.label} value={f.value} />)}
    </div>
  );
}

function ScholarshipsOverviewStrip({
  scholarshipFiles,
  itemsByFileId,
}: {
  scholarshipFiles: StudentFileRecord[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
}) {
  const t = useTranslations("visaScholarships");
  if (scholarshipFiles.length < 2) return null;
  return (
    <nav aria-label={t("studentScholarships.filesOverviewLabel")} className="flex flex-wrap items-center gap-2">
      {scholarshipFiles.map((sf) => {
        const allItems = itemsByFileId[sf.id] ?? [];
        const reqItems = allItems.filter((i) => i.isRequired);
        const done = reqItems.filter((i) => i.status === "validated").length;
        const complete = reqItems.length > 0 && done === reqItems.length;
        const noSpecific = allItems.length === 0;
        return (
          <a
            key={sf.id}
            href={`#scholarship-card-${sf.id}`}
            className="inline-flex min-h-touch items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-fast hover:border-primary-border hover:bg-primary-subtle sm:min-h-0"
          >
            {sf.countryCode ? <CountryFlag code={sf.countryCode} size="sm" /> : null}
            <span className="max-w-56 truncate">{sf.scholarshipName ?? t("studentScholarships.title")}</span>
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums", complete ? "bg-success-bg text-success-fg" : noSpecific ? "bg-info-bg text-info-fg" : "bg-muted text-muted-foreground")}>
              {complete ? <CheckCircle2 className="size-3" aria-hidden="true" /> : noSpecific ? <Info className="size-3" aria-hidden="true" /> : null}
              <span>{noSpecific ? "—" : `${done}/${reqItems.length}`}</span>
            </span>
          </a>
        );
      })}
    </nav>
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
  isAdmin,
  items,
  onePerYearTypes,
  allDocumentTypes,
  onDelete,
}: {
  sf: StudentFileRecord;
  canEdit: boolean;
  isAdmin?: boolean;
  items: ChecklistDocumentItem[];
  onePerYearTypes: OnePerYearTypeOption[];
  allDocumentTypes?: DocumentTypeOption[];
  onDelete: () => void;
}) {
  const t = useTranslations("visaScholarships");
  const providerLabel = useProviderLabel();
  return (
    <div data-testid={`scholarship-file-${sf.scholarshipId ?? sf.id}`}>
      <DocumentChecklist
        id={`scholarship-card-${sf.id}`}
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
        allDocumentTypes={allDocumentTypes}
        isAdmin={isAdmin}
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
      <ScholarshipsOverviewStrip scholarshipFiles={props.scholarshipFiles} itemsByFileId={props.itemsByFileId} />
      {props.scholarshipFiles.length === 0 ? (
        <EmptyState icon={<Award className="size-5" aria-hidden="true" />} title={t("studentScholarships.emptyTitle")} description={t("studentScholarships.emptyDescription")} />
      ) : null}
      {props.scholarshipFiles.map((sf) => (
        <ScholarshipFilePanel key={sf.id} sf={sf} canEdit={props.canEdit} isAdmin={props.isAdmin} items={props.itemsByFileId[sf.id] ?? []} onePerYearTypes={props.onePerYearTypes} allDocumentTypes={props.allDocumentTypes} onDelete={() => del.setDeleteTarget(sf)} />
      ))}
      <AddScholarshipFileDialog open={addOpen} studentId={props.studentId} studentCountryId={props.studentCountryId} studentLevelCode={props.studentLevelCode} studentDesiredFieldId={props.studentDesiredFieldId} existingScholarshipIds={existingIds} availableScholarships={props.availableScholarships} onOpenChange={setAddOpen} />
      <ConfirmDialog open={del.deleteTarget !== null} onOpenChange={(o) => { if (!o) del.setDeleteTarget(null); }} title={t("dialogs.deleteFile.title")} description={t("dialogs.deleteFile.description")} confirmLabel={t("actions.deleteFile")} pending={del.deleting} onConfirm={() => void del.confirmDelete()} />
    </div>
  );
}
