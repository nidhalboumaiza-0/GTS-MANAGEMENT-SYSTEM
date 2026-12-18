"use client";

import * as React from "react";
import { Briefcase, GraduationCap, Plus, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { deleteApplicationAction } from "../actions";
import type { ApplicationFeeItem, ApplicationListItem, StudentApplicationsBundle, SuggestedUniversityItem } from "../types";
import { ApplicationCardRow } from "./application-card-row";
import { EditApplicationDocsDialog } from "./edit-application-docs-dialog";
import { MarkFeePaidDialog, RecordPaymentDialog } from "./fee-and-payment-dialogs";
import { NewApplicationDialog } from "./new-application-dialog";
import { StudentFinanceSummary } from "./student-finance-summary";

function SuggestedUniversitiesSection({
  suggestions, canEdit, onApply,
}: {
  suggestions: SuggestedUniversityItem[]; canEdit: boolean; onApply: (universityId: string) => void;
}) {
  const t = useTranslations("applications.suggested");
  if (suggestions.length === 0) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-2"><Sparkles className="size-4 text-primary" aria-hidden="true" /><CardTitle>{t("title")}</CardTitle></CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {suggestions.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-3 rounded-control border border-border bg-muted/20 p-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <CountryLabel code={u.countryCode} name={u.countryName} size="sm" />
                  {u.agencyApplicationCount > 0 ? <Badge tone="info">{t("usedByAgency", { count: u.agencyApplicationCount })}</Badge> : null}
                </div>
                <Link href={`/universities/${u.id}`} className="block truncate text-sm font-semibold text-foreground hover:text-primary hover:underline">{u.name}</Link>
                {u.city ? <p className="text-xs text-muted-foreground">{u.city}</p> : null}
              </div>
              {canEdit ? (
                <Button type="button" size="sm" variant={u.alreadyApplied ? "outline" : "default"} onClick={() => onApply(u.id)}>
                  <GraduationCap className="size-3.5" aria-hidden="true" /><span>{t("applyButton")}</span>
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function ApplicationsListSection({
  applications, canEdit, onOpenNew, onMarkPaid, onAttachReceipt, onEditDocs, onRequestDelete,
}: {
  applications: ApplicationListItem[]; canEdit: boolean; onOpenNew: () => void;
  onMarkPaid: (app: ApplicationListItem) => void; onAttachReceipt: (app: ApplicationListItem, fee: ApplicationFeeItem) => void;
  onEditDocs: (app: ApplicationListItem) => void; onRequestDelete: (app: ApplicationListItem) => void;
}) {
  const t = useTranslations("applications");
  if (applications.length === 0) {
    return (
      <EmptyState
        icon={<Briefcase className="size-6" aria-hidden="true" />}
        title={t("empty.title")}
        description={t("empty.description")}
        action={canEdit ? <Button type="button" onClick={onOpenNew}><Plus className="size-4" aria-hidden="true" /><span>{t("actions.newApplication")}</span></Button> : undefined}
      />
    );
  }
  return (
    <div className="space-y-3">
      {applications.map((app) => (
        <ApplicationCardRow key={app.id} app={app} canEdit={canEdit} onMarkPaid={onMarkPaid} onAttachReceipt={onAttachReceipt} onEditDocs={onEditDocs} onRequestDelete={onRequestDelete} />
      ))}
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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold text-foreground">{t("list.heading")}</h2>
          <Badge tone="neutral">{t("list.countBadge", { count: p.bundle.applications.length })}</Badge>
        </div>
        {p.canEdit ? <Button type="button" onClick={() => openNew()}><Plus className="size-4" aria-hidden="true" /><span>{t("actions.newApplication")}</span></Button> : null}
      </div>
      <StudentFinanceSummary financeByCurrency={p.bundle.financeByCurrency} payments={p.bundle.payments} canEdit={p.canEdit} onOpenRecordPayment={() => setPaymentOpen(true)} />
      <ApplicationsListSection applications={p.bundle.applications} canEdit={p.canEdit} onOpenNew={() => openNew()} onMarkPaid={(a) => setFeeTarget({ app: a, attachFee: null })} onAttachReceipt={(a, fee) => setFeeTarget({ app: a, attachFee: fee })} onEditDocs={setEditDocsTarget} onRequestDelete={setDeleteTarget} />
      <SuggestedUniversitiesSection suggestions={p.bundle.suggestedUniversities} canEdit={p.canEdit} onApply={openNew} />
      <NewApplicationDialog open={newAppOpen} onOpenChange={setNewAppOpen} studentId={p.studentId} studentCountryId={p.studentCountryId} studentLevelId={p.studentLevelId} studentDesiredFieldId={p.studentDesiredFieldId} bundle={p.bundle} preselectedUniversityId={preselectedUnivId} />
      <EditApplicationDocsDialog open={Boolean(editDocsTarget)} onOpenChange={(o) => { if (!o) setEditDocsTarget(null); }} app={editDocsTarget} documentOptions={p.bundle.documentOptions} />
      <MarkFeePaidDialog open={Boolean(feeTarget)} onOpenChange={(o) => { if (!o) setFeeTarget(null); }} application={feeTarget?.app ?? null} attachFee={feeTarget?.attachFee ?? null} todayTunis={p.bundle.todayTunis} />
      <RecordPaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} studentId={p.studentId} financeByCurrency={p.bundle.financeByCurrency} defaultCountryCode={p.studentCountryCode} todayTunis={p.bundle.todayTunis} />
      <ConfirmDialog open={Boolean(deleteTarget)} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }} title={t("dialogs.delete.title", { university: deleteTarget?.universityName ?? "" })} description={t("dialogs.delete.description")} confirmLabel={tCommon("delete")} destructive pending={deleting} onConfirm={handleConfirmDeleteApp} />
    </div>
  );
}
