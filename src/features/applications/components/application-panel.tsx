"use client";

import { ExternalLink, Globe, Pencil, StickyNote, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { DetailItem, DetailList } from "@/components/ui/detail-list";
import { PaneSection } from "@/components/ui/pane-section";
import { StatusBand } from "@/components/ui/status-band";
import { Link } from "@/i18n/navigation";
import type { ApplicationListItem } from "../types";
import { ApplicationFeeValue, type FeeHandlers } from "./application-fee-value";
import { ApplicationDocumentsSection } from "./application-documents-section";
import { APPLICATION_STATUS_CONFIG } from "./application-status-badge";
import { ApplicationStatusSelect } from "./application-status-select";
import { ConfirmAiDecisionButton } from "./confirm-ai-decision-button";

export interface ApplicationPanelHandlers extends FeeHandlers {
  applicationFileId?: string | null;
  onEditDocs: (app: ApplicationListItem) => void;
  onRequestDelete: (app: ApplicationListItem) => void;
}

function PanelLinks({ app, canEdit, onRequestDelete }: { app: ApplicationListItem } & Pick<ApplicationPanelHandlers, "canEdit" | "onRequestDelete">) {
  const t = useTranslations("applications.actions");
  const tCommon = useTranslations("common");
  return (
    <div className="-ms-3 flex shrink-0 flex-wrap items-center gap-1 sm:ms-0">
      {app.websiteUrl ? (
        <Button asChild size="sm" variant="ghost">
          <a href={app.websiteUrl} target="_blank" rel="noopener noreferrer"><Globe className="size-3.5" aria-hidden="true" /><span>{t("website")}</span></a>
        </Button>
      ) : null}
      {app.applicationUrl ? (
        <Button asChild size="sm" variant="ghost">
          <a href={app.applicationUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden="true" /><span>{t("portal")}</span></a>
        </Button>
      ) : null}
      {canEdit ? (
        <Button type="button" size="sm" variant="ghost" aria-label={tCommon("delete")} title={tCommon("delete")} className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg" onClick={() => onRequestDelete(app)}>
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

/** Who the application is for: the university first, then the programme. */
function PanelSubject(p: { app: ApplicationListItem } & Pick<ApplicationPanelHandlers, "canEdit" | "onRequestDelete">) {
  const { app } = p;
  return (
    <div className="flex flex-col gap-2.5 px-4 pt-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <CountryLabel code={app.countryCode} name={app.countryName} size="sm" />
          {app.platformName ? (
            <span className="rounded-full border border-border bg-surface-subtle px-2.5 py-0.5 font-medium text-muted-foreground">
              {app.platformName}
            </span>
          ) : null}
        </div>
        <h3 className="text-base font-semibold leading-snug text-foreground sm:text-lg">
          <Link href={`/universities/${app.universityId}`} className="hover:text-primary hover:underline">{app.universityName}</Link>
        </h3>
        {app.programName ? <p className="text-sm font-medium text-foreground">{app.programName}</p> : null}
      </div>
      <PanelLinks app={app} canEdit={p.canEdit} onRequestDelete={p.onRequestDelete} />
    </div>
  );
}

function DocumentsSentValue({ app, canEdit, onEditDocs }: { app: ApplicationListItem } & Pick<ApplicationPanelHandlers, "canEdit" | "onEditDocs">) {
  const t = useTranslations("applications.list");
  const label = <span className="tabular-nums">{t("docsSentCount", { count: app.documents.length })}</span>;
  if (!canEdit) return label;
  return (
    <button type="button" className="inline-flex min-h-touch items-center gap-1.5 rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0" onClick={() => onEditDocs(app)}>
      {label}
      <span className="sr-only">{t("editDocs")}</span>
      <Pencil className="size-3.5" aria-hidden="true" />
    </button>
  );
}

/** One application: its status first, then who it is for, then its facts. */
export function ApplicationPanel({ app, ...handlers }: { app: ApplicationListItem } & ApplicationPanelHandlers) {
  const t = useTranslations("applications.fields");
  const tStatus = useTranslations("statuses.application");
  const format = useFormatter();
  const { tone, icon } = APPLICATION_STATUS_CONFIG[app.status];

  return (
    <Card className="overflow-hidden" data-testid={`application-${app.id}`}>
      <StatusBand tone={tone} icon={icon} label={tStatus(app.status)} className="py-2">
        {handlers.canEdit ? <ApplicationStatusSelect app={app} /> : null}
      </StatusBand>
      <ConfirmAiDecisionButton app={app} canEdit={handlers.canEdit} />
      <PanelSubject app={app} canEdit={handlers.canEdit} onRequestDelete={handlers.onRequestDelete} />
      <DetailList className="grid-cols-2 px-4 py-3.5 sm:grid-cols-3 sm:px-6">
        <DetailItem label={t("appliedOn")}>
          <time dateTime={app.appliedOn} className="tabular-nums">{format.dateTime(new Date(`${app.appliedOn}T12:00:00Z`), { dateStyle: "medium" })}</time>
        </DetailItem>
        <DetailItem label={t("feeShort")}>
          <ApplicationFeeValue app={app} canEdit={handlers.canEdit} onMarkPaid={handlers.onMarkPaid} onAttachReceipt={handlers.onAttachReceipt} />
        </DetailItem>
        <DetailItem label={t("documentsShort")}>
          <DocumentsSentValue app={app} canEdit={handlers.canEdit} onEditDocs={handlers.onEditDocs} />
        </DetailItem>
      </DetailList>
      <ApplicationDocumentsSection app={app} canEdit={handlers.canEdit} applicationFileId={handlers.applicationFileId} />
      {app.note ? (
        <PaneSection as="h4" icon={StickyNote} title={t("note")} className="space-y-1 bg-surface-subtle/40 py-3">
          <p dir="auto" className="max-w-prose whitespace-pre-wrap text-sm text-foreground">{app.note}</p>
        </PaneSection>
      ) : null}
    </Card>
  );
}
