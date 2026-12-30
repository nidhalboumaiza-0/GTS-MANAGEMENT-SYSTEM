"use client";

import * as React from "react";
import { BookOpen, CheckCircle2, FilePlus2, FileText, Stamp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryFlag, CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TabHeading } from "@/components/ui/tab-heading";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { assignVisaTypeToFileAction } from "../actions";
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

function UnassignedVisaTypePicker({
  vf,
  studentId,
  availableVisaTypes,
}: {
  vf: StudentFileRecord;
  studentId: string;
  availableVisaTypes: VisaTypeOption[];
}) {
  const t = useTranslations("visaScholarships");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const matching = availableVisaTypes.filter((vt) => !vf.countryId || vt.countryId === vf.countryId);
  const options = matching.length > 0 ? matching : availableVisaTypes;
  const [selectedId, setSelectedId] = React.useState(options[0]?.id ?? "");
  const [saving, setSaving] = React.useState(false);

  async function handleAssign() {
    if (!selectedId) return;
    setSaving(true);
    const res = await assignVisaTypeToFileAction({ studentFileId: vf.id, studentId, visaTypeId: selectedId, locale });
    setSaving(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("studentVisa.visaTypeAssigned"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-3 rounded-card border border-warning-border bg-warning-bg p-4">
      <p className="text-sm font-semibold text-warning-fg">{t("studentVisa.chooseVisaTypeTitle")}</p>
      <p className="text-xs text-warning-fg">{t("studentVisa.chooseVisaTypeDesc")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={selectedId} onValueChange={setSelectedId}>
          <SelectTrigger className="w-full sm:w-80"><SelectValue placeholder={t("studentVisa.chooseVisaTypePlaceholder")} /></SelectTrigger>
          <SelectContent>{options.map((vt) => <SelectItem key={vt.id} value={vt.id}>{vt.visaName || vt.visaType}</SelectItem>)}</SelectContent>
        </Select>
        <Button type="button" size="sm" disabled={saving || !selectedId} onClick={() => void handleAssign()}>{t("studentVisa.chooseVisaTypeButton")}</Button>
      </div>
    </div>
  );
}

function VisaFilePanel(p: {
  vf: StudentFileRecord; studentId: string; availableVisaTypes: VisaTypeOption[];
  canEdit: boolean; isAdmin?: boolean; items: ChecklistDocumentItem[];
  onePerYearTypes: OnePerYearTypeOption[]; allDocumentTypes?: DocumentTypeOption[]; onDelete: () => void;
}) {
  const t = useTranslations("visaScholarships");
  const { vf } = p;
  if ((!vf.visaTypeId || !vf.visaType) && p.items.length === 0 && p.canEdit) {
    return (
      <div className="space-y-2" data-testid={`visa-file-unassigned-${vf.id}`}>
        <UnassignedVisaTypePicker vf={vf} studentId={p.studentId} availableVisaTypes={p.availableVisaTypes} />
      </div>
    );
  }
  const { title, detail } = splitVisaName(vf.visaName || t(`visaTypes.${vf.visaType ?? ""}`, { defaultValue: vf.visaType ?? "" }));
  return (
    <div data-testid={`visa-file-${vf.visaType ?? vf.id}`}>
      <DocumentChecklist
        id={`visa-card-${vf.id}`}
        eyebrow={vf.countryCode && vf.countryName ? <CountryLabel code={vf.countryCode} name={vf.countryName} size="sm" /> : null}
        title={title} description={detail} actions={p.canEdit ? <DeleteFileButton onClick={p.onDelete} /> : null}
        fileStatus={vf.status} studentFileId={vf.id} onePerYearTypes={p.onePerYearTypes}
        allDocumentTypes={p.allDocumentTypes} isAdmin={p.isAdmin} items={p.items} canEdit={p.canEdit}
        emptyTitle={t("studentVisa.noDocsTitle")} emptyDescription={t("studentVisa.noDocsDescription")}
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
        <VisaFilePanel key={vf.id} vf={vf} studentId={props.studentId} availableVisaTypes={props.availableVisaTypes} canEdit={props.canEdit} isAdmin={props.isAdmin} items={props.itemsByFileId[vf.id] ?? []} onePerYearTypes={props.onePerYearTypes} allDocumentTypes={props.allDocumentTypes} onDelete={() => del.setDeleteTarget(vf)} />
      ))}
      <CreateVisaFileDialog open={createOpen} studentId={props.studentId} defaultCountryId={props.studentCountryId} existingVisaTypeIds={existingIds} availableVisaTypes={props.availableVisaTypes} onOpenChange={setCreateOpen} />
      <ConfirmDialog open={del.deleteTarget !== null} onOpenChange={(o) => { if (!o) del.setDeleteTarget(null); }} title={t("dialogs.deleteFile.title")} description={t("dialogs.deleteFile.description")} confirmLabel={t("actions.deleteFile")} pending={del.deleting} onConfirm={() => void del.confirmDelete()} />
    </div>
  );
}
