"use client";

import * as React from "react";
import { AlertTriangle, Check, ChevronDown, ChevronUp, Sparkles, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { acceptEmailToCheckAction, dismissEmailToCheckAction } from "../ai/actions";
import type { ProposedEmailChange } from "../ai/schemas";
import { studentEmailHref } from "../mail-params";
import type { EmailListItem } from "../types";
import { EmailBodyViewer } from "./email-body-viewer";
import { ImportanceBadge } from "./importance-badge";
import { SkippedAttachmentsBadge } from "./skipped-attachments-badge";

const EDITABLE_STATUSES = ["preparing", "submitted", "accepted", "refused", "withdrawn"] as const;

function ToCheckStatusBadges({ email }: { email: EmailListItem }) {
  const t = useTranslations("emails");
  const confidencePct = email.confidence !== null && email.confidence !== undefined ? Math.round(email.confidence * 100) : null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {email.category ? <Badge tone="neutral">{t(`aiCategories.${email.category}`)}</Badge> : null}
      {confidencePct !== null ? <Badge tone="warning">{t("toCheck.confidence", { pct: confidencePct })}</Badge> : null}
      {email.lastError === "AI paused" ? <Badge tone="danger">{t("toCheck.aiPausedBadge")}</Badge> : null}
      {email.aiStatus === "failed_final" ? <Badge tone="danger">{t("toCheck.aiFailedFinalBadge")}</Badge> : null}
      <ImportanceBadge score={email.importance} reason={email.importanceReason} />
      <SkippedAttachmentsBadge meta={email.aiAttachmentMeta} />
      <CardTitle className="truncate text-base">{email.subject || t("noSubject")}</CardTitle>
    </div>
  );
}

function ToCheckCardHeader({
  email,
  dateLabel,
  showBody,
  onToggleBody,
}: {
  email: EmailListItem;
  dateLabel: string;
  showBody: boolean;
  onToggleBody: () => void;
}) {
  const t = useTranslations("emails");
  const senderLabel = email.senderName ? `${email.senderName} <${email.sender}>` : email.sender;

  return (
    <CardHeader className="pb-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <ToCheckStatusBadges email={email} />
          <p className="text-xs text-muted-foreground">
            {email.studentId && email.studentName ? (
              <Link href={studentEmailHref(email.studentId, email.id)} className="font-medium text-primary hover:underline">{email.studentName}</Link>
            ) : (
              <span>{t("toCheck.unmatched")}</span>
            )}
            {` · ${senderLabel} · ${dateLabel}`}
          </p>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onToggleBody}>
          {showBody ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
          <span>{showBody ? t("toCheck.hideBody") : t("toCheck.showBody")}</span>
        </Button>
      </div>
    </CardHeader>
  );
}

function ApplicationStatusProposalFields({
  change,
  studentApplications,
  onPatch,
}: {
  change: ProposedEmailChange;
  studentApplications: NonNullable<EmailListItem["studentApplications"]>;
  onPatch: (patch: Partial<ProposedEmailChange>) => void;
}) {
  const t = useTranslations("emails");
  const tApp = useTranslations("applications");
  return (
    <div className="flex flex-1 flex-col gap-2 sm:flex-row">
      <Select value={change.applicationId ?? ""} onValueChange={(v) => onPatch({ applicationId: v || null })}>
        <SelectTrigger aria-required="true" className="sm:flex-1">
          <SelectValue placeholder={t("toCheck.selectApplicationPlaceholder")} />
        </SelectTrigger>
        <SelectContent>
          {studentApplications.map((app) => (
            <SelectItem key={app.id} value={app.id}>
              {app.programName ? `${app.universityName} — ${app.programName}` : app.universityName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={change.targetStatus ?? "submitted"} onValueChange={(v) => onPatch({ targetStatus: v as ProposedEmailChange["targetStatus"] })}>
        <SelectTrigger className="sm:w-44"><SelectValue placeholder={t("toCheck.statusPlaceholder")} /></SelectTrigger>
        <SelectContent>{EDITABLE_STATUSES.map((st) => <SelectItem key={st} value={st}>{tApp(`statuses.${st}`)}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

function ProposedChangesEditor({
  emailId,
  changes,
  studentApplications,
  onChange,
}: {
  emailId: string;
  changes: ProposedEmailChange[];
  studentApplications: NonNullable<EmailListItem["studentApplications"]>;
  onChange: (index: number, patch: Partial<ProposedEmailChange>) => void;
}) {
  const t = useTranslations("emails");
  if (changes.length === 0) return <p className="text-xs text-muted-foreground">{t("toCheck.noProposal")}</p>;

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{t("toCheck.proposedTitle")}</p>
      {changes.map((c, idx) => (
        <div key={`${emailId}-prop-${idx}`} className="flex flex-col gap-2 rounded-control border border-border p-2.5 sm:flex-row sm:items-center">
          <Badge tone="neutral" className="shrink-0">{t(`toCheck.kinds.${c.kind}`)}</Badge>
          {c.kind === "application_status" ? (
            <ApplicationStatusProposalFields change={c} studentApplications={studentApplications} onPatch={(p) => onChange(idx, p)} />
          ) : (
            <>
              <Input aria-label={t("toCheck.editTitleLabel")} placeholder={t("toCheck.editTitlePlaceholder")} value={c.title ?? c.note ?? ""} onChange={(e) => onChange(idx, c.kind === "visa_note" ? { note: e.target.value } : { title: e.target.value })} className="flex-1" />
              <Input type="date" dir="ltr" aria-label={t("tasks.dueDateLabel")} placeholder={t("tasks.dueDatePlaceholder")} value={c.dueDate ?? ""} onChange={(e) => onChange(idx, { dueDate: e.target.value || null })} className="sm:w-40" />
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function ReviewFooterActions(p: {
  canAccept: boolean;
  hasStudent: boolean;
  busy: "accept" | "dismiss" | null;
  showDismiss: boolean;
  dismissReason: string;
  onReasonChange: (v: string) => void;
  onShowDismiss: (v: boolean) => void;
  onAccept: () => void;
  onConfirmDismiss: () => void;
}) {
  const t = useTranslations("emails");
  if (p.showDismiss) {
    return (
      <div className="flex flex-col gap-2 rounded-control border border-border bg-surface-subtle p-2.5 sm:flex-row">
        <Input aria-label={t("toCheck.dismissReasonLabel")} placeholder={t("toCheck.dismissPlaceholder")} value={p.dismissReason} onChange={(e) => p.onReasonChange(e.target.value)} className="flex-1" />
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="destructive" disabled={p.busy !== null} onClick={p.onConfirmDismiss}><span>{t("toCheck.confirmDismiss")}</span></Button>
          <Button type="button" size="sm" variant="ghost" disabled={p.busy !== null} onClick={() => p.onShowDismiss(false)}><span>{t("toCheck.cancel")}</span></Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {p.hasStudent ? <Button type="button" size="sm" disabled={!p.canAccept || p.busy !== null} onClick={p.onAccept}><Check className="size-4" aria-hidden="true" /><span>{t("toCheck.accept")}</span></Button> : null}
      <Button type="button" size="sm" variant="outline" disabled={p.busy !== null} onClick={() => p.onShowDismiss(true)}><X className="size-4" aria-hidden="true" /><span>{t("toCheck.dismiss")}</span></Button>
    </div>
  );
}

export function EmailToCheckCard({ email }: { email: EmailListItem }) {
  const t = useTranslations("emails");
  const locale = useLocale() as AppLocale;
  const format = useFormatter();
  const router = useRouter();
  const { toast } = useToast();
  const [changes, setChanges] = React.useState<ProposedEmailChange[]>(email.proposedChanges ?? []);
  const [showBody, setShowBody] = React.useState(false);
  const [showDismiss, setShowDismiss] = React.useState(false);
  const [dismissReason, setDismissReason] = React.useState("");
  const [busy, setBusy] = React.useState<"accept" | "dismiss" | null>(null);
  const dateLabel = format.dateTime(new Date(email.receivedAt), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" });
  const missingApp = changes.some((c) => c.kind === "application_status" && !c.applicationId);

  async function runReviewAction(mode: "accept" | "dismiss") {
    setBusy(mode);
    const res =
      mode === "accept"
        ? await acceptEmailToCheckAction({ emailId: email.id, changes, locale })
        : await dismissEmailToCheckAction({ emailId: email.id, reason: dismissReason, locale });
    setBusy(null);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else { toast({ title: t(mode === "accept" ? "toCheck.accepted" : "toCheck.dismissed"), tone: "success" }); router.refresh(); }
  }

  return (
    <Card>
      <ToCheckCardHeader email={email} dateLabel={dateLabel} showBody={showBody} onToggleBody={() => setShowBody((v) => !v)} />
      <CardContent className="space-y-3">
        {email.aiStatus === "failed_final" ? (
          <div className="flex items-start gap-2 rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <p>{t("toCheck.aiFailedFinal")}</p>
          </div>
        ) : null}
        {email.summary ? (
          <div className="flex items-start gap-2 rounded-control border border-border bg-surface-subtle px-3 py-2 text-xs text-foreground">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <p>{email.summary}</p>
          </div>
        ) : null}
        <ProposedChangesEditor emailId={email.id} changes={changes} studentApplications={email.studentApplications ?? []} onChange={(idx, patch) => setChanges((p) => p.map((c, i) => (i === idx ? { ...c, ...patch } : c)))} />
        {showBody ? <EmailBodyViewer bodyText={email.bodyText} bodyPrunedAt={email.bodyPrunedAt} /> : null}
        <ReviewFooterActions canAccept={!missingApp} hasStudent={Boolean(email.studentId)} busy={busy} showDismiss={showDismiss} dismissReason={dismissReason} onReasonChange={setDismissReason} onShowDismiss={setShowDismiss} onAccept={() => runReviewAction("accept")} onConfirmDismiss={() => runReviewAction("dismiss")} />
      </CardContent>
    </Card>
  );
}
