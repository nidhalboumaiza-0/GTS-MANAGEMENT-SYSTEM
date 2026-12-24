"use client";

import * as React from "react";
import { Briefcase, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { TabHeading } from "@/components/ui/tab-heading";
import { useToast } from "@/components/ui/toast";
import { TONE_TEXT } from "@/components/ui/tone";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { deleteApplicationAction } from "../actions";
import { APPLICATION_STATUSES } from "../schemas";
import type { ApplicationFeeItem, ApplicationListItem, StudentApplicationsBundle } from "../types";
import { ApplicationPanel, type ApplicationPanelHandlers } from "./application-panel";
import { APPLICATION_STATUS_CONFIG } from "./application-status-badge";
import { EditApplicationDocsDialog } from "./edit-application-docs-dialog";
import { MarkFeePaidDialog, RecordPaymentDialog } from "./fee-and-payment-dialogs";
import { NewApplicationDialog } from "./new-application-dialog";
import { StudentFinanceSummary } from "./student-finance-summary";
import { SuggestedUniversities } from "./suggested-universities";

/** How many applications stand at each status, in one glance. */
function ApplicationStatusCounts({ applications }: { applications: ApplicationListItem[] }) {
  const t = useTranslations("applications.list");
  const tStatus = useTranslations("statuses.application");
  const counts = APPLICATION_STATUSES.map((status) => ({ status, count: applications.filter((a) => a.status === status).length })).filter((c) => c.count > 0);
  if (counts.length === 0) return null;
  return (
    <ul aria-label={t("summaryLabel")} className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {counts.map(({ status, count }) => {
        const { tone, icon: Icon } = APPLICATION_STATUS_CONFIG[status];
        return (
          <li key={status} className={cn("inline-flex items-center gap-1.5", TONE_TEXT[tone])}>
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span>{tStatus(status)}</span>
            <span className="font-semibold tabular-nums">{count}</span>
          </li>
        );
      })}
    </ul>
  );
}

function ApplicationsList({ applications, onOpenNew, ...handlers }: { applications: ApplicationListItem[]; onOpenNew: () => void } & ApplicationPanelHandlers) {
  const t = useTranslations("applications");
  if (applications.length === 0) {
    return (
      <EmptyState
        icon={<Briefcase className="size-6" aria-hidden="true" />}
        title={t("empty.title")}
        description={t("empty.description")}
        action={handlers.canEdit ? <Button type="button" onClick={onOpenNew}><Plus className="size-4" aria-hidden="true" /><span>{t("actions.newApplication")}</span></Button> : undefined}
      />
    );
  }
  return (
    <div className="space-y-5">
      <ApplicationStatusCounts applications={applications} />
      {applications.map((app) => <ApplicationPanel key={app.id} app={app} {...handlers} />)}
    </div>
  );
}

export function StudentApplicationsTab(p: {
  studentId: string; studentCountryId: string; studentCountryCode: string; studentLevelId: string;
  studentDesiredFieldId: string | null; canEdit: boolean; bundle: StudentApplicationsBundle; initialNewAppUniversityId?: string | null;
}) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();

  const [newAppOpen, setNewAppOpen] = React.useState(Boolean(p.initialNewAppUniversityId && p.canEdit));
  const [preselectedUnivId, setPreselectedUnivId] = React.useState<string | null>(p.initialNewAppUniversityId ?? null);
  const [feeTarget, setFeeTarget] = React.useState<{ app: ApplicationListItem; attachFee?: ApplicationFeeItem | null } | null>(null);
  const [editDocsTarget, setEditDocsTarget] = React.useState<ApplicationListItem | null>(null);
  const [paymentOpen, setPaymentOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<ApplicationListItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const openNew = (univId?: string) => { setPreselectedUnivId(univId ?? null); setNewAppOpen(true); };

  async function handleConfirmDeleteApp() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteApplicationAction({ applicationId: deleteTarget.id, locale });
    setDeleting(false); setDeleteTarget(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.applicationDeleted"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <TabHeading
        title={t("list.heading")}
        actions={p.canEdit ? <Button type="button" size="sm" onClick={() => openNew()}><Plus className="size-4" aria-hidden="true" /><span>{t("actions.newApplication")}</span></Button> : null}
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ApplicationsList applications={p.bundle.applications} canEdit={p.canEdit} onOpenNew={() => openNew()} onMarkPaid={(a) => setFeeTarget({ app: a, attachFee: null })} onAttachReceipt={(a, fee) => setFeeTarget({ app: a, attachFee: fee })} onEditDocs={setEditDocsTarget} onRequestDelete={setDeleteTarget} />
        </div>
        <div className="min-w-0 space-y-6">
          <StudentFinanceSummary financeByCurrency={p.bundle.financeByCurrency} payments={p.bundle.payments} canEdit={p.canEdit} onOpenRecordPayment={() => setPaymentOpen(true)} />
          <SuggestedUniversities suggestions={p.bundle.suggestedUniversities} canEdit={p.canEdit} onApply={openNew} />
        </div>
      </div>
      <NewApplicationDialog open={newAppOpen} onOpenChange={setNewAppOpen} studentId={p.studentId} studentCountryId={p.studentCountryId} studentLevelId={p.studentLevelId} studentDesiredFieldId={p.studentDesiredFieldId} bundle={p.bundle} preselectedUniversityId={preselectedUnivId} />
      <EditApplicationDocsDialog open={Boolean(editDocsTarget)} onOpenChange={(o) => { if (!o) setEditDocsTarget(null); }} app={editDocsTarget} documentOptions={p.bundle.documentOptions} />
      <MarkFeePaidDialog open={Boolean(feeTarget)} onOpenChange={(o) => { if (!o) setFeeTarget(null); }} application={feeTarget?.app ?? null} attachFee={feeTarget?.attachFee ?? null} todayTunis={p.bundle.todayTunis} />
      <RecordPaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} studentId={p.studentId} financeByCurrency={p.bundle.financeByCurrency} defaultCountryCode={p.studentCountryCode} todayTunis={p.bundle.todayTunis} />
      <ConfirmDialog open={Boolean(deleteTarget)} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }} title={t("dialogs.delete.title", { university: deleteTarget?.universityName ?? "" })} description={t("dialogs.delete.description")} confirmLabel={tCommon("delete")} destructive pending={deleting} onConfirm={handleConfirmDeleteApp} />
    </div>
  );
}
