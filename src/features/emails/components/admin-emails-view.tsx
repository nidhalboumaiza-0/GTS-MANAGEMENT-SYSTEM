"use client";

import * as React from "react";
import { Lock, MailWarning, RefreshCw, UserPlus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link } from "@/i18n/navigation";
import type { AdminEmailsQueueBundle, EmailListItem } from "../types";
import { AiMatchCandidatesPanel } from "./ai-match-candidates";
import { AssignEmailDialog } from "./assign-email-dialog";
import { EmailBodyViewer } from "./email-body-viewer";
import { SkippedAttachmentsBadge } from "./skipped-attachments-badge";

function QueueEmailCard({
  email,
  showAssign,
  onAssign,
}: {
  email: EmailListItem;
  showAssign: boolean;
  onAssign: (email: EmailListItem) => void;
}) {
  const t = useTranslations("emails");
  const format = useFormatter();
  const dateLabel = format.dateTime(new Date(email.receivedAt), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Tunis",
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {email.isRestricted ? (
                <Badge tone="danger"><Lock className="size-3" aria-hidden="true" /><span>{t("admin.restrictedBadge")}</span></Badge>
              ) : (
                <Badge tone="warning"><MailWarning className="size-3" aria-hidden="true" /><span>{t("admin.unmatchedBadge")}</span></Badge>
              )}
              <SkippedAttachmentsBadge meta={email.aiAttachmentMeta} />
              <CardTitle className="truncate text-base">{email.subject || t("noSubject")}</CardTitle>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {email.senderName ? `${email.senderName} <${email.sender}>` : email.sender} · {dateLabel}
            </p>
          </div>
          {showAssign ? (
            <Button type="button" size="sm" onClick={() => onAssign(email)}>
              <UserPlus className="size-3.5" aria-hidden="true" />
              <span>{t("admin.assignButton")}</span>
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="pt-1">
        {showAssign ? <AiMatchCandidatesPanel emailId={email.id} candidates={email.aiMatchCandidates} /> : null}
        <EmailBodyViewer bodyText={email.bodyText} bodyPrunedAt={email.bodyPrunedAt} />
      </CardContent>
    </Card>
  );
}

function EmailQueueTabPanel({
  items,
  page,
  pageSize,
  total,
  tabName,
  emptyTitle,
  emptyDesc,
  showAssign,
  onAssign,
}: {
  items: EmailListItem[];
  page: number;
  pageSize: number;
  total: number;
  tabName: "unmatched" | "restricted";
  emptyTitle: string;
  emptyDesc: string;
  showAssign: boolean;
  onAssign: (email: EmailListItem) => void;
}) {
  const EmptyIcon = tabName === "restricted" ? Lock : MailWarning;
  if (items.length === 0) {
    return <EmptyState icon={<EmptyIcon className="size-5" aria-hidden="true" />} title={emptyTitle} description={emptyDesc} />;
  }
  return (
    <>
      <div className="space-y-3">
        {items.map((item) => <QueueEmailCard key={item.id} email={item} showAssign={showAssign} onAssign={onAssign} />)}
      </div>
      <Pagination
        page={page}
        totalPages={Math.max(1, Math.ceil(total / pageSize))}
        totalItems={total}
        pageSize={pageSize}
        getHref={(p) => `/emails?tab=${tabName}&page=${p}`}
      />
    </>
  );
}

export function AdminEmailsView({
  bundle,
  initialTab,
}: {
  bundle: AdminEmailsQueueBundle;
  initialTab: "unmatched" | "restricted";
}) {
  const t = useTranslations("emails");
  const [assigningEmail, setAssigningEmail] = React.useState<EmailListItem | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("admin.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("admin.subtitle")}</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/config/inbox"><RefreshCw className="size-4" aria-hidden="true" /><span>{t("admin.syncConfigLink")}</span></Link>
        </Button>
      </div>

      <Tabs defaultValue={initialTab}>
        <TabsList>
          <TabsTrigger value="unmatched"><MailWarning className="size-4" aria-hidden="true" /><span>{t("admin.tabs.unmatched", { count: bundle.unmatchedTotal })}</span></TabsTrigger>
          <TabsTrigger value="restricted"><Lock className="size-4" aria-hidden="true" /><span>{t("admin.tabs.restricted", { count: bundle.restrictedTotal })}</span></TabsTrigger>
        </TabsList>
        <TabsContent value="unmatched" className="space-y-4">
          <EmailQueueTabPanel items={bundle.unmatched} page={bundle.unmatchedPage} pageSize={bundle.pageSize} total={bundle.unmatchedTotal} tabName="unmatched" emptyTitle={t("admin.emptyUnmatchedTitle")} emptyDesc={t("admin.emptyUnmatchedDesc")} showAssign onAssign={setAssigningEmail} />
        </TabsContent>
        <TabsContent value="restricted" className="space-y-4">
          <EmailQueueTabPanel items={bundle.restricted} page={bundle.restrictedPage} pageSize={bundle.pageSize} total={bundle.restrictedTotal} tabName="restricted" emptyTitle={t("admin.emptyRestrictedTitle")} emptyDesc={t("admin.emptyRestrictedDesc")} showAssign={false} onAssign={setAssigningEmail} />
        </TabsContent>
      </Tabs>

      <AssignEmailDialog email={assigningEmail} onOpenChange={(open) => { if (!open) setAssigningEmail(null); }} />
    </div>
  );
}
