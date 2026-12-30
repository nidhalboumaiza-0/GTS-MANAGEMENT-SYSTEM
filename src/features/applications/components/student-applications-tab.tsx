"use client";

import * as React from "react";
import { Briefcase, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { TabHeading } from "@/components/ui/tab-heading";
import { useToast } from "@/components/ui/toast";
import { TONE_FILL, TONE_TEXT } from "@/components/ui/tone";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { deleteApplicationAction } from "../actions";
import { APPLICATION_STATUSES } from "../schemas";
import type { ApplicationFeeItem, ApplicationListItem, ApplicationStatus, StudentApplicationsBundle } from "../types";
import { ApplicationPanel, type ApplicationPanelHandlers } from "./application-panel";
import { APPLICATION_STATUS_CONFIG } from "./application-status-badge";
import { EditApplicationDocsDialog } from "./edit-application-docs-dialog";
import { MarkFeePaidDialog, RecordPaymentDialog } from "./fee-and-payment-dialogs";
import { NewApplicationDialog } from "./new-application-dialog";
import { StudentFinanceSummary } from "./student-finance-summary";
import { SuggestedUniversities } from "./suggested-universities";

const FILTER_PILL_BASE =
  "inline-flex min-h-touch items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0";

function StatusFilterPill({
  status,
  count,
  selected,
  onClick,
}: {
  status: ApplicationStatus;
  count: number;
  selected: boolean;
  onClick: () => void;
}) {
  const tStatus = useTranslations("statuses.application");
  const { tone, icon: Icon } = APPLICATION_STATUS_CONFIG[status];
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(FILTER_PILL_BASE, selected ? TONE_FILL[tone] : cn("border-border bg-surface hover:bg-muted", TONE_TEXT[tone]))}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{tStatus(status)}</span>
      <span className="font-semibold tabular-nums">{count}</span>
    </button>
  );
}

/** Interactive status filter pills so dense application lists filter in one click. */
function ApplicationStatusFilterBar({
  applications,
  activeStatus,
  onSelectStatus,
}: {
  applications: ApplicationListItem[];
  activeStatus: ApplicationStatus | "all";
  onSelectStatus: (next: ApplicationStatus | "all") => void;
}) {
  const t = useTranslations("applications.list");
  const counts = APPLICATION_STATUSES.map((status) => ({
    status,
    count: applications.filter((a) => a.status === status).length,
  })).filter((c) => c.count > 0);
  if (counts.length === 0) return null;

  return (
    <div role="group" aria-label={t("summaryLabel")} className="flex flex-wrap items-center gap-2">
      {applications.length > 1 ? (
        <button
          type="button"
          aria-pressed={activeStatus === "all"}
          onClick={() => onSelectStatus("all")}
          className={cn(FILTER_PILL_BASE, activeStatus === "all" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-foreground hover:bg-muted")}
        >
          <span>{t("filterAll")}</span>
          <span className="font-semibold tabular-nums">{applications.length}</span>
        </button>
      ) : null}
      {counts.map(({ status, count }) => (
        <StatusFilterPill
          key={status}
          status={status}
          count={count}
          selected={activeStatus === status}
          onClick={() => onSelectStatus(activeStatus === status && applications.length > 1 ? "all" : status)}
        />
      ))}
    </div>
  );
}

function ApplicationsList({ applications, onOpenNew, ...handlers }: { applications: ApplicationListItem[]; onOpenNew: () => void } & ApplicationPanelHandlers) {
  const t = useTranslations("applications");
  const [statusFilter, setStatusFilter] = React.useState<ApplicationStatus | "all">("all");
  const visibleApps = React.useMemo(() => {
    if (statusFilter === "all") return applications;
    const matching = applications.filter((a) => a.status === statusFilter);
    return matching.length > 0 ? matching : applications;
  }, [applications, statusFilter]);
  const effectiveFilter = statusFilter !== "all" && applications.some((a) => a.status === statusFilter) ? statusFilter : "all";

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
    <div className="space-y-4">
      <ApplicationStatusFilterBar applications={applications} activeStatus={effectiveFilter} onSelectStatus={setStatusFilter} />
      {visibleApps.map((app) => <ApplicationPanel key={app.id} app={app} {...handlers} />)}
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
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7 2xl:col-span-8">
          <ApplicationsList applications={p.bundle.applications} applicationFileId={p.bundle.applicationFileId} canEdit={p.canEdit} onOpenNew={() => openNew()} onMarkPaid={(a) => setFeeTarget({ app: a, attachFee: null })} onAttachReceipt={(a, fee) => setFeeTarget({ app: a, attachFee: fee })} onEditDocs={setEditDocsTarget} onRequestDelete={setDeleteTarget} />
        </div>
        <div className="min-w-0 space-y-6 xl:col-span-5 2xl:col-span-4">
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
