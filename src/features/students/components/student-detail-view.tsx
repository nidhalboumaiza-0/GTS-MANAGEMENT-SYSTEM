"use client";

import * as React from "react";
import { ArrowLeft, AlertTriangle, Award, Briefcase, History, Info, Mail, Stamp, UserCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { ActivityHistoryPanel, type ActivityHistoryResult } from "@/features/activity";
import { StudentNotesCard, type StudentNotesRecord } from "@/features/assistant";
import { StudentApplicationsTab, type StudentApplicationsBundle } from "@/features/applications";
import { ApplicationEmailCard, type StudentCredentialSummary } from "@/features/credentials";
import { StudentIdentityCard, type StudentIdentityRecord } from "@/features/pdf-forms";
import { StudentPortalAccountCard, type StudentPortalAccountSummary } from "@/features/student-portal";
import {
  DocumentChecklist,
  type ChecklistDocumentItem,
  type DocumentTypeOption,
  type OnePerYearTypeOption,
} from "@/features/documents";
import {
  StudentEmailsTab,
  StudentTasksCard,
  StudentUnreadCount,
  type EmailAiChangeItem,
  type StudentEmailsBundle,
  type StudentTaskItem,
} from "@/features/emails";
import {
  StudentScholarshipsTab,
  StudentVisaTab,
  type StudentFilesBundle,
} from "@/features/visa-scholarships";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { setArchiveStudentAction } from "../admin-actions";
import type { StudentDetail } from "../types";
import { DeleteStudentDialog, ReassignStudentsDialog } from "./student-admin-dialogs";
import { StudentHeaderCard, StudentInfoPanel } from "./student-detail-sections";
import { useStudentTab } from "./use-student-tab";
import { navigateBackToStudentsList } from "./use-students-return-url";

interface StudentDetailTabsProps {
  detail: StudentDetail;
  applicationFileId: string | null;
  checklist: ChecklistDocumentItem[];
  itemsByFileId: Record<string, ChecklistDocumentItem[]>;
  onePerYearTypes: OnePerYearTypeOption[];
  allDocumentTypes: DocumentTypeOption[];
  studentFilesBundle: StudentFilesBundle;
  applicationsBundle: StudentApplicationsBundle;
  credentialSummary: StudentCredentialSummary;
  emailsBundle: StudentEmailsBundle;
  tasksBundle: { tasks: StudentTaskItem[]; aiChanges: EmailAiChangeItem[]; visaAiNote: string | null };
  notesRecord: StudentNotesRecord;
  identityData: { identity: StudentIdentityRecord | null; identityAiEnabled: boolean };
  portalAccountSummary?: StudentPortalAccountSummary;
  initialNewAppUniversityId: string | null;
  activityData: ActivityHistoryResult | null;
  activityFilters: { action: string; studentId: string; fromDate: string; toDate: string };
}

function FormationProConfirmBanner({ isAdmin }: { isAdmin: boolean }) {
  const t = useTranslations("students.studyPath");
  return (
    <div role="status" className="flex flex-wrap items-start justify-between gap-2 rounded-card border border-warning-border bg-warning-bg p-3.5 text-sm text-warning-fg">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold">{t("listToConfirmTitle")}</p>
          <p className="text-xs">{t("listToConfirmBody")}</p>
        </div>
      </div>
      {isAdmin ? <Link href="/config/requirements" className="text-xs font-medium underline hover:opacity-80">{t("configureListLink")}</Link> : null}
    </div>
  );
}

function OverviewTabContent({ p, openTab }: { p: StudentDetailTabsProps; openTab: (t: "applications") => void }) {
  const t = useTranslations("students");
  return (
    <TabsContent value="overview" className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
      <div className="min-w-0 space-y-6 xl:col-span-7 2xl:col-span-8">
        <StudentTasksCard studentId={p.detail.id} tasks={p.tasksBundle.tasks} aiChanges={p.tasksBundle.aiChanges} visaAiNote={p.tasksBundle.visaAiNote} canEdit={p.detail.canEdit} />
        {p.detail.formationProNeedsConfirm ? <FormationProConfirmBanner isAdmin={p.detail.isAdmin} /> : null}
        <DocumentChecklist
          title={t("detail.checklist.title")} items={p.checklist} fileStatus={p.detail.status}
          studentFileId={p.applicationFileId ?? undefined} onePerYearTypes={p.onePerYearTypes}
          allDocumentTypes={p.allDocumentTypes} isAdmin={p.detail.isAdmin} allowAddYear
          showOriginGroups originCountryLabel={p.detail.countryName} originLevelLabel={p.detail.levelName}
          canEdit={p.detail.canEdit} emptyTitle={t("detail.checklist.emptyTitle")} emptyDescription={t("detail.checklist.emptyDescription")}
          actions={
            <Button type="button" variant="ghost" size="sm" onClick={() => openTab("applications")}>
              <Briefcase className="size-3.5" aria-hidden="true" />
              <span>{t("detail.tabs.applications", { count: p.applicationsBundle.applications.length })}</span>
            </Button>
          }
        />
        <StudentNotesCard notes={p.notesRecord} canEdit={p.detail.canEdit} />
      </div>
      <div className="min-w-0 space-y-6 xl:col-span-5 2xl:col-span-4">
        <StudentInfoPanel detail={p.detail} />
        <StudentIdentityCard studentId={p.detail.id} identity={p.identityData.identity} identityAiEnabled={p.identityData.identityAiEnabled} canEdit={p.detail.canEdit} />
        <ApplicationEmailCard studentId={p.detail.id} studentApplicationEmail={p.detail.applicationEmail} summary={p.credentialSummary} />
        {p.portalAccountSummary ? (
          <StudentPortalAccountCard
            studentId={p.detail.id}
            defaultEmail={p.detail.email}
            canEdit={p.detail.canEdit}
            summary={p.portalAccountSummary}
          />
        ) : null}
      </div>
    </TabsContent>
  );
}

function StudentDetailTabs(p: StudentDetailTabsProps) {
  const t = useTranslations("students");
  const showHistory = p.detail.isAdmin && p.activityData !== null;
  const { tab, openTab } = useStudentTab(showHistory);

  return (
    <Tabs value={tab} onValueChange={openTab}>
      <TabsList className="flex-wrap">
        <TabsTrigger value="overview"><UserCheck className="size-4" aria-hidden="true" /><span>{t("detail.tabs.application")}</span></TabsTrigger>
        <TabsTrigger value="applications"><Briefcase className="size-4" aria-hidden="true" /><span>{t("detail.tabs.applications", { count: p.applicationsBundle.applications.length })}</span></TabsTrigger>
        <TabsTrigger value="visa"><Stamp className="size-4" aria-hidden="true" /><span>{t("detail.tabs.visa", { count: p.studentFilesBundle.visaFiles.length })}</span></TabsTrigger>
        <TabsTrigger value="scholarships"><Award className="size-4" aria-hidden="true" /><span>{t("detail.tabs.scholarships", { count: p.studentFilesBundle.scholarshipFiles.length })}</span></TabsTrigger>
        <TabsTrigger value="emails">
          <Mail className="size-4" aria-hidden="true" /><span>{t("detail.tabs.emails")}</span>
          <StudentUnreadCount studentId={p.detail.id} bundle={p.emailsBundle} />
        </TabsTrigger>
        {showHistory ? <TabsTrigger value="history"><History className="size-4" aria-hidden="true" /><span>{t("detail.tabs.history")}</span></TabsTrigger> : null}
      </TabsList>
      <OverviewTabContent p={p} openTab={openTab} />
      <TabsContent value="visa">
        <StudentVisaTab studentId={p.detail.id} studentCountryId={p.detail.countryId} studentCountryCode={p.detail.countryCode} canEdit={p.detail.canEdit} isAdmin={p.detail.isAdmin} visaFiles={p.studentFilesBundle.visaFiles} availableVisaTypes={p.studentFilesBundle.availableVisaTypes} itemsByFileId={p.itemsByFileId} onePerYearTypes={p.onePerYearTypes} allDocumentTypes={p.allDocumentTypes} />
      </TabsContent>
      <TabsContent value="scholarships">
        <StudentScholarshipsTab studentId={p.detail.id} studentCountryId={p.detail.countryId} studentLevelCode={p.detail.levelCode} studentDesiredFieldId={p.detail.desiredStudyFieldId} canEdit={p.detail.canEdit} isAdmin={p.detail.isAdmin} scholarshipFiles={p.studentFilesBundle.scholarshipFiles} availableScholarships={p.studentFilesBundle.availableScholarships} itemsByFileId={p.itemsByFileId} onePerYearTypes={p.onePerYearTypes} allDocumentTypes={p.allDocumentTypes} />
      </TabsContent>
      <TabsContent value="applications">
        <StudentApplicationsTab studentId={p.detail.id} studentCountryId={p.detail.countryId} studentCountryCode={p.detail.countryCode} studentLevelId={p.detail.levelId} studentStudyPath={p.detail.studyPath} studentDesiredFieldId={p.detail.desiredStudyFieldId} canEdit={p.detail.canEdit} bundle={p.applicationsBundle} initialNewAppUniversityId={p.initialNewAppUniversityId} />
      </TabsContent>
      <TabsContent value="emails"><StudentEmailsTab studentId={p.detail.id} bundle={p.emailsBundle} canEdit={p.detail.canEdit} /></TabsContent>
      {showHistory && p.activityData ? (
        <TabsContent value="history"><ActivityHistoryPanel data={p.activityData} basePath={`/students/${p.detail.id}`} currentFilters={p.activityFilters} preservedParams={{ tab: "history" }} showEmployeeFilter fixedStudentId={p.detail.id} /></TabsContent>
      ) : null}
    </Tabs>
  );
}

export function StudentDetailView(props: StudentDetailTabsProps) {
  const t = useTranslations("students");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [dialog, setDialog] = React.useState<"reassign" | "archive" | "delete" | null>(null);
  const [archiving, setArchiving] = React.useState(false);
  const isArchived = props.detail.status === "archived";

  async function handleArchiveConfirm() {
    setArchiving(true);
    const res = await setArchiveStudentAction({ studentId: props.detail.id, archived: !isArchived, locale });
    setArchiving(false);
    setDialog(null);
    if (res.errorKey) return toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    toast({ title: t(isArchived ? "toasts.unarchivedTitle" : "toasts.archivedTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Button type="button" variant="ghost" size="sm" onClick={() => navigateBackToStudentsList(router)}>
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToList")}</span>
      </Button>
      {!props.detail.canEdit ? (
        <div role="status" className="flex items-start gap-2.5 rounded-card border border-info-border bg-info-bg p-3.5 text-sm text-info-fg">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t(isArchived ? "detail.archivedReadOnlyNotice" : "detail.readOnlyNotice")}</span>
        </div>
      ) : null}
      <StudentHeaderCard detail={props.detail} onOpenReassign={() => setDialog("reassign")} onOpenArchive={() => setDialog("archive")} onOpenDelete={() => setDialog("delete")} />
      <StudentDetailTabs {...props} />
      {props.detail.isAdmin ? (
        <>
          <ReassignStudentsDialog open={dialog === "reassign"} studentIds={[props.detail.id]} staffMembers={props.detail.staffMembers} defaultAssigneeId={props.detail.assignedToId} onOpenChange={(o) => setDialog(o ? "reassign" : null)} />
          <ConfirmDialog open={dialog === "archive"} onOpenChange={(o) => setDialog(o ? "archive" : null)} title={t(isArchived ? "dialogs.unarchive.title" : "dialogs.archive.title", { name: props.detail.fullName })} description={t(isArchived ? "dialogs.unarchive.description" : "dialogs.archive.description")} confirmLabel={t(isArchived ? "actions.unarchive" : "actions.archive")} pending={archiving} onConfirm={handleArchiveConfirm} />
          <DeleteStudentDialog open={dialog === "delete"} studentId={props.detail.id} studentFullName={props.detail.fullName} onOpenChange={(o) => setDialog(o ? "delete" : null)} />
        </>
      ) : null}
    </div>
  );
}
