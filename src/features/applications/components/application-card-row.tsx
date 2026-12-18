"use client";

import * as React from "react";
import { CheckCircle2, CircleDashed, Download, ExternalLink, FileText, Globe, Paperclip, Pencil, Trash2 } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { updateApplicationStatusAction } from "../actions";
import { formatCurrencyAmount } from "../currency";
import { createFeeReceiptSignedUrlAction } from "../fee-actions";
import { APPLICATION_STATUSES } from "../schemas";
import type { ApplicationFeeItem, ApplicationListItem, ApplicationStatus } from "../types";
import { ApplicationStatusBadge } from "./application-status-badge";

function PaidFeeRow({
  app, fee, canEdit, onAttachReceipt,
}: {
  app: ApplicationListItem; fee: ApplicationFeeItem; canEdit: boolean; onAttachReceipt: (app: ApplicationListItem, fee: ApplicationFeeItem) => void;
}) {
  const t = useTranslations("applications");
  const locale = useLocale() as AppLocale;
  const format = useFormatter();
  const { toast } = useToast();
  const [opening, setOpening] = React.useState(false);

  async function handleOpenReceipt() {
    setOpening(true);
    const res = await createFeeReceiptSignedUrlAction({ feeId: fee.id, mode: "download", locale });
    setOpening(false);
    if (!res.ok || !res.signedUrl) return toast({ title: t(`errors.${res.errorKey ?? "storageError"}`), tone: "danger" });
    window.open(res.signedUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone="success">
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{t("fees.paidAmountOn", { amount: formatCurrencyAmount(fee.amount, fee.currency, locale), date: format.dateTime(new Date(`${fee.paidOn}T12:00:00Z`), { dateStyle: "short" }) })}</span>
      </Badge>
      {fee.receiptPath ? (
        <Button type="button" size="sm" variant="ghost" disabled={opening} onClick={() => void handleOpenReceipt()}>
          <Download className="size-3.5" aria-hidden="true" /><span>{t("fees.receipt")}</span>
        </Button>
      ) : canEdit ? (
        <Button type="button" size="sm" variant="ghost" onClick={() => onAttachReceipt(app, fee)}>
          <Paperclip className="size-3.5" aria-hidden="true" /><span>{t("fees.attachReceiptShort")}</span>
        </Button>
      ) : null}
    </div>
  );
}

function ApplicationPaidSection({
  app, canEdit, onMarkPaid, onAttachReceipt,
}: {
  app: ApplicationListItem; canEdit: boolean; onMarkPaid: (app: ApplicationListItem) => void; onAttachReceipt: (app: ApplicationListItem, fee: ApplicationFeeItem) => void;
}) {
  const t = useTranslations("applications.fees");
  const latestFee = app.fees[0];
  if (latestFee) return <PaidFeeRow app={app} fee={latestFee} canEdit={canEdit} onAttachReceipt={onAttachReceipt} />;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone="neutral"><CircleDashed className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("unpaid")}</span></Badge>
      {canEdit ? <Button type="button" size="sm" variant="outline" onClick={() => onMarkPaid(app)}><span>{t("markPaidButton")}</span></Button> : null}
    </div>
  );
}

function ApplicationExternalLinks({ app }: { app: ApplicationListItem }) {
  const t = useTranslations("applications.actions");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {app.websiteUrl ? (
        <Button asChild size="sm" variant="outline">
          <a href={app.websiteUrl} target="_blank" rel="noopener noreferrer">
            <Globe className="size-3.5" aria-hidden="true" /><span>{t("website")}</span><ExternalLink className="size-3 rtl:-scale-x-100" aria-hidden="true" />
          </a>
        </Button>
      ) : null}
      {app.applicationUrl ? (
        <Button asChild size="sm" variant="outline">
          <a href={app.applicationUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden="true" /><span>{t("portal")}</span>
          </a>
        </Button>
      ) : null}
    </div>
  );
}

function ApplicationRowSummary({
  app,
  canEdit,
  onEditDocs,
}: {
  app: ApplicationListItem;
  canEdit: boolean;
  onEditDocs: (app: ApplicationListItem) => void;
}) {
  const t = useTranslations("applications");
  const locale = useLocale() as AppLocale;
  const format = useFormatter();
  const feeText = app.isFree || app.expectedFeeAmount === null || !app.expectedFeeCurrency
    ? t("fees.free")
    : formatCurrencyAmount(app.expectedFeeAmount, app.expectedFeeCurrency, locale);

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/students?country=${app.countryCode}`} className="inline-flex items-center hover:text-primary hover:underline">
          <CountryLabel code={app.countryCode} name={app.countryName} size="sm" />
        </Link>
        <Link href={`/universities/${app.universityId}`} className="text-base font-semibold text-foreground hover:text-primary hover:underline">{app.universityName}</Link>
        {app.platformName ? <Badge tone="info">{app.platformName}</Badge> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {app.programName ? <><span className="font-medium text-foreground">{app.programName}</span><span aria-hidden="true">·</span></> : null}
        <span className="tabular-nums">{format.dateTime(new Date(`${app.appliedOn}T12:00:00Z`), { dateStyle: "medium" })}</span>
        <span aria-hidden="true">·</span>
        <span>{feeText}</span>
        <span aria-hidden="true">·</span>
        {canEdit ? (
          <button
            type="button"
            onClick={() => onEditDocs(app)}
            className="inline-flex min-h-touch items-center gap-1 rounded-sm px-1 text-primary underline-offset-4 hover:underline sm:min-h-0"
          >
            <FileText className="size-3.5" aria-hidden="true" />
            <span className="tabular-nums">{t("list.docsSentCount", { count: app.documents.length })}</span>
            <Pencil className="size-3" aria-hidden="true" />
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 tabular-nums"><FileText className="size-3.5" aria-hidden="true" /><span>{t("list.docsSentCount", { count: app.documents.length })}</span></span>
        )}
      </div>
      {app.note ? <p className="text-xs text-muted-foreground">{app.note}</p> : null}
    </div>
  );
}

function ApplicationStatusControls({ app, canEdit, onRequestDelete }: { app: ApplicationListItem; canEdit: boolean; onRequestDelete: (app: ApplicationListItem) => void }) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  async function handleStatusChange(nextStatus: ApplicationStatus) {
    if (nextStatus === app.status) return;
    setBusy(true);
    const res = await updateApplicationStatusAction({ applicationId: app.id, status: nextStatus, locale });
    setBusy(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.statusUpdated"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canEdit ? (
        <Select value={app.status} disabled={busy} onValueChange={(v) => void handleStatusChange(v as ApplicationStatus)}>
          <SelectTrigger aria-label={t("fields.statusFor", { university: app.universityName })} className="w-auto min-w-40">
            <SelectValue><ApplicationStatusBadge status={app.status} /></SelectValue>
          </SelectTrigger>
          <SelectContent>{APPLICATION_STATUSES.map((st) => <SelectItem key={st} value={st}><ApplicationStatusBadge status={st} /></SelectItem>)}</SelectContent>
        </Select>
      ) : (
        <ApplicationStatusBadge status={app.status} />
      )}
      {canEdit ? (
        <Button type="button" size="sm" variant="ghost" aria-label={tCommon("delete")} onClick={() => onRequestDelete(app)}>
          <Trash2 className="size-4 text-danger-fg" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

export function ApplicationCardRow(props: {
  app: ApplicationListItem; canEdit: boolean; onMarkPaid: (app: ApplicationListItem) => void;
  onAttachReceipt: (app: ApplicationListItem, fee: ApplicationFeeItem) => void;
  onEditDocs: (app: ApplicationListItem) => void;
  onRequestDelete: (app: ApplicationListItem) => void;
}) {
  return (
    <Card>
      <CardContent className="space-y-3 pt-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <ApplicationRowSummary app={props.app} canEdit={props.canEdit} onEditDocs={props.onEditDocs} />
          <ApplicationStatusControls app={props.app} canEdit={props.canEdit} onRequestDelete={props.onRequestDelete} />
        </div>
        <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
          <ApplicationPaidSection app={props.app} canEdit={props.canEdit} onMarkPaid={props.onMarkPaid} onAttachReceipt={props.onAttachReceipt} />
          <ApplicationExternalLinks app={props.app} />
        </div>
      </CardContent>
    </Card>
  );
}
