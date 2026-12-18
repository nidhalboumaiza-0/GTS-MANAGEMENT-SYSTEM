"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  History,
  Info,
  Pencil,
  Trash2,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { FileStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryLabel } from "@/components/ui/country-flag";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { ActivityHistoryPanel, type ActivityHistoryResult } from "@/features/activity";
import { DocumentChecklist, type ChecklistDocumentItem } from "@/features/documents";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { setArchiveStudentAction } from "../admin-actions";
import type { StudentDetail } from "../types";
import { PassportExpiryBadge } from "./passport-expiry-badge";
import { DeleteStudentDialog, ReassignStudentsDialog } from "./student-admin-dialogs";

function DetailField({ label, value, dir }: { label: string; value: string | null | undefined; dir?: "ltr" | "rtl" }) {
  const t = useTranslations("students");
  return (
    <div className="space-y-0.5">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd dir={dir} className="break-words text-sm text-foreground">
        {value && value.trim().length > 0 ? value : <span className="text-muted-foreground">{t("detail.emptyValue")}</span>}
      </dd>
    </div>
  );
}

function StudentInfoGrid({ detail }: { detail: StudentDetail }) {
  const t = useTranslations("students");
  const format = useFormatter();
  const isArchived = detail.status === "archived";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>{t("detail.sections.identityAndContact")}</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DetailField label={t("fields.firstName")} value={detail.firstName} />
            <DetailField label={t("fields.lastName")} value={detail.lastName} />
            <DetailField label={t("fields.nameAr")} value={detail.nameAr} dir="rtl" />
            <DetailField label={t("fields.phone")} value={detail.phone} dir="ltr" />
            <DetailField label={t("fields.email")} value={detail.email} dir="ltr" />
            <DetailField label={t("fields.applicationEmail")} value={detail.applicationEmail} dir="ltr" />
            <DetailField label={t("fields.address")} value={detail.address} />
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("detail.sections.dossierAndPassport")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DetailField label={t("fields.passportNumber")} value={detail.passportNumber} dir="ltr" />
            <DetailField label={t("fields.passportExpiry")} value={detail.passportExpiry ? format.dateTime(new Date(`${detail.passportExpiry}T12:00:00Z`), { dateStyle: "medium" }) : null} />
            <DetailField label={t("fields.registeredOn")} value={format.dateTime(new Date(`${detail.registeredOn}T12:00:00Z`), { dateStyle: "medium" })} />
            <DetailField label={t("fields.assignedTo")} value={detail.assignedToName} />
            <DetailField label={t("fields.desiredStudyField")} value={detail.desiredStudyFieldName} />
            <DetailField label={t("fields.createdBy")} value={detail.createdByName} />
            <DetailField label={t("fields.status")} value={isArchived ? t("detail.archivedState") : undefined} />
          </dl>
          {detail.note ? (
            <div className="rounded-control border border-border bg-muted/40 p-3 text-sm">
              <p className="mb-1 text-xs font-medium text-muted-foreground">{t("fields.note")}</p>
              <p className="whitespace-pre-wrap text-foreground">{detail.note}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function StudentHeaderActions({ detail, onOpenReassign, onOpenArchive, onOpenDelete }: { detail: StudentDetail; onOpenReassign: () => void; onOpenArchive: () => void; onOpenDelete: () => void }) {
  const t = useTranslations("students");
  const isArchived = detail.status === "archived";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {detail.canEdit ? (
        <Button asChild variant="outline" size="sm">
          <Link href={`/students/${detail.id}/edit`}>
            <Pencil className="size-3.5" aria-hidden="true" />
            <span>{t("actions.edit")}</span>
          </Link>
        </Button>
      ) : null}
      {detail.isAdmin ? (
        <>
          <Button type="button" variant="outline" size="sm" onClick={onOpenReassign}><UserPlus className="size-3.5" aria-hidden="true" /><span>{t("actions.reassign")}</span></Button>
          <Button type="button" variant="outline" size="sm" onClick={onOpenArchive}>
            {isArchived ? <ArchiveRestore className="size-3.5" aria-hidden="true" /> : <Archive className="size-3.5" aria-hidden="true" />}
            <span>{t(isArchived ? "actions.unarchive" : "actions.archive")}</span>
          </Button>
          <Button type="button" variant="destructive" size="sm" onClick={onOpenDelete}><Trash2 className="size-3.5" aria-hidden="true" /><span>{t("actions.delete")}</span></Button>
        </>
      ) : null}
    </div>
  );
}

function StudentHeaderCard({ detail, onOpenReassign, onOpenArchive, onOpenDelete }: { detail: StudentDetail; onOpenReassign: () => void; onOpenArchive: () => void; onOpenDelete: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{detail.fullName}</h1>
            <FileStatusBadge status={detail.status} />
            <PassportExpiryBadge state={detail.passportExpiryState} />
          </div>
          {detail.nameAr ? <p className="text-sm text-muted-foreground" dir="rtl">{detail.nameAr}</p> : null}
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <CountryLabel code={detail.countryCode} name={detail.countryName} size="sm" />
            <span aria-hidden="true">·</span>
            <span>{detail.levelName}</span>
            <span aria-hidden="true">·</span>
            <span>{detail.assignedToName}</span>
          </div>
        </div>
        <StudentHeaderActions detail={detail} onOpenReassign={onOpenReassign} onOpenArchive={onOpenArchive} onOpenDelete={onOpenDelete} />
      </CardContent>
    </Card>
  );
}

function StudentDetailTabs({ detail, checklist, initialTab, activityData, activityFilters }: { detail: StudentDetail; checklist: ChecklistDocumentItem[]; initialTab: "overview" | "history"; activityData: ActivityHistoryResult | null; activityFilters: { action: string; studentId: string; fromDate: string; toDate: string } }) {
  const t = useTranslations("students");
  const showHistory = detail.isAdmin && activityData !== null;
  return (
    <Tabs defaultValue={showHistory && initialTab === "history" ? "history" : "overview"}>
      <TabsList>
        <TabsTrigger value="overview"><UserCheck className="size-4" aria-hidden="true" /><span>{t("detail.tabs.overview")}</span></TabsTrigger>
        {showHistory ? <TabsTrigger value="history"><History className="size-4" aria-hidden="true" /><span>{t("detail.tabs.history")}</span></TabsTrigger> : null}
      </TabsList>
      <TabsContent value="overview" className="space-y-4">
        <StudentInfoGrid detail={detail} />
        <DocumentChecklist
          title={t("detail.checklist.title")}
          items={checklist}
          fileStatus={detail.status}
          canEdit={detail.canEdit}
          emptyTitle={t("detail.checklist.emptyTitle")}
          emptyDescription={t("detail.checklist.emptyDescription")}
        />
      </TabsContent>
      {showHistory ? (
        <TabsContent value="history">
          <ActivityHistoryPanel data={activityData} basePath={`/students/${detail.id}`} currentFilters={activityFilters} preservedParams={{ tab: "history" }} />
        </TabsContent>
      ) : null}
    </Tabs>
  );
}

export function StudentDetailView({ detail, checklist, initialTab, activityData, activityFilters }: { detail: StudentDetail; checklist: ChecklistDocumentItem[]; initialTab: "overview" | "history"; activityData: ActivityHistoryResult | null; activityFilters: { action: string; studentId: string; fromDate: string; toDate: string } }) {
  const t = useTranslations("students");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [dialog, setDialog] = React.useState<"reassign" | "archive" | "delete" | null>(null);
  const [archiving, setArchiving] = React.useState(false);
  const isArchived = detail.status === "archived";

  async function handleArchiveConfirm() {
    setArchiving(true);
    const res = await setArchiveStudentAction({ studentId: detail.id, archived: !isArchived, locale });
    setArchiving(false);
    setDialog(null);
    if (res.errorKey) { toast({ title: t(`errors.${res.errorKey}`), tone: "danger" }); return; }
    toast({ title: t(isArchived ? "toasts.unarchivedTitle" : "toasts.archivedTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href="/students"><ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToList")}</span></Link>
      </Button>
      {!detail.canEdit ? (
        <div role="status" className="flex items-start gap-2.5 rounded-card border border-info-border bg-info-bg p-3.5 text-sm text-info-fg">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t(isArchived ? "detail.archivedReadOnlyNotice" : "detail.readOnlyNotice")}</span>
        </div>
      ) : null}
      <StudentHeaderCard detail={detail} onOpenReassign={() => setDialog("reassign")} onOpenArchive={() => setDialog("archive")} onOpenDelete={() => setDialog("delete")} />
      <StudentDetailTabs detail={detail} checklist={checklist} initialTab={initialTab} activityData={activityData} activityFilters={activityFilters} />
      {detail.isAdmin ? (
        <>
          <ReassignStudentsDialog open={dialog === "reassign"} studentIds={[detail.id]} staffMembers={detail.staffMembers} defaultAssigneeId={detail.assignedToId} onOpenChange={(o) => setDialog(o ? "reassign" : null)} />
          <ConfirmDialog open={dialog === "archive"} onOpenChange={(o) => setDialog(o ? "archive" : null)} title={t(isArchived ? "dialogs.unarchive.title" : "dialogs.archive.title", { name: detail.fullName })} description={t(isArchived ? "dialogs.unarchive.description" : "dialogs.archive.description")} confirmLabel={t(isArchived ? "actions.unarchive" : "actions.archive")} pending={archiving} onConfirm={handleArchiveConfirm} />
          <DeleteStudentDialog open={dialog === "delete"} studentId={detail.id} studentFullName={detail.fullName} onOpenChange={(o) => setDialog(o ? "delete" : null)} />
        </>
      ) : null}
    </div>
  );
}
