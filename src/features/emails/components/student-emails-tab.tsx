"use client";

import * as React from "react";
import { CheckCheck, Mail, MailOpen, Paperclip } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { toggleEmailReadAction } from "../actions";
import type { EmailListItem, StudentEmailsBundle } from "../types";
import { EmailBodyViewer } from "./email-body-viewer";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function EmailAttachmentsList({ emailId, attachments }: { emailId: string; attachments: EmailListItem["attachments"] }) {
  if (attachments.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {attachments.map((att) => (
        <a
          key={`${emailId}-${att.part}`}
          href={`/api/emails/${emailId}/attachments/${encodeURIComponent(att.part)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-control items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1 text-xs font-medium text-foreground hover:bg-muted"
        >
          <Paperclip className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span dir="ltr">{att.name}</span>
          <span className="text-muted-foreground" dir="ltr">({formatFileSize(att.size)})</span>
        </a>
      ))}
    </div>
  );
}

function EmailRowCard({ email }: { email: EmailListItem }) {
  const t = useTranslations("emails");
  const locale = useLocale() as AppLocale;
  const format = useFormatter();
  const router = useRouter();
  const { toast } = useToast();
  const [expanded, setExpanded] = React.useState(!email.isRead);
  const [toggling, setToggling] = React.useState(false);

  const dateLabel = format.dateTime(new Date(email.receivedAt), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" });

  async function handleToggleRead() {
    setToggling(true);
    const res = await toggleEmailReadAction({ emailId: email.id, read: !email.isRead, locale });
    setToggling(false);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else router.refresh();
  }

  return (
    <Card className={cn(!email.isRead && "border-primary-border")}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <button type="button" onClick={() => setExpanded((v) => !v)} className="min-w-0 flex-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={email.isRead ? "neutral" : "info"}>{t(email.isRead ? "status.read" : "status.unread")}</Badge>
              {email.universityName ? <Badge tone="neutral">{email.universityName}</Badge> : null}
              <CardTitle className="truncate text-base">{email.subject || t("noSubject")}</CardTitle>
            </div>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {email.senderName ? `${email.senderName} <${email.sender}>` : email.sender} · {dateLabel}
            </p>
          </button>
          <Button type="button" size="sm" variant="outline" disabled={toggling} onClick={handleToggleRead}>
            {email.isRead ? <Mail className="size-3.5" aria-hidden="true" /> : <MailOpen className="size-3.5" aria-hidden="true" />}
            <span>{email.isRead ? t("actions.markUnread") : t("actions.markRead")}</span>
          </Button>
        </div>
      </CardHeader>
      {expanded ? (
        <CardContent className="space-y-3 pt-1">
          <EmailBodyViewer bodyText={email.bodyText} bodyPrunedAt={email.bodyPrunedAt} />
          <EmailAttachmentsList emailId={email.id} attachments={email.attachments} />
        </CardContent>
      ) : null}
    </Card>
  );
}

export function StudentEmailsTab({
  studentId,
  bundle,
}: {
  studentId: string;
  bundle: StudentEmailsBundle;
}) {
  const t = useTranslations("emails");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-foreground">{t("studentTab.title")}</h3>
          <Badge tone="neutral">{t("studentTab.count", { count: bundle.total })}</Badge>
          {bundle.unreadCount > 0 ? (
            <Badge tone="info">{t("studentTab.unreadCount", { count: bundle.unreadCount })}</Badge>
          ) : (
            <Badge tone="success"><CheckCheck className="size-3" aria-hidden="true" /><span>{t("studentTab.allRead")}</span></Badge>
          )}
        </div>
      </div>

      {bundle.items.length === 0 ? (
        <EmptyState
          icon={<Mail className="size-5" aria-hidden="true" />}
          title={t("studentTab.emptyTitle")}
          description={t("studentTab.emptyDescription")}
        />
      ) : (
        <>
          <div className="space-y-3">
            {bundle.items.map((email) => <EmailRowCard key={email.id} email={email} />)}
          </div>
          <Pagination
            page={bundle.page}
            totalPages={Math.max(1, Math.ceil(bundle.total / bundle.pageSize))}
            totalItems={bundle.total}
            pageSize={bundle.pageSize}
            getHref={(p) => `/students/${studentId}?tab=emails&page=${p}`}
          />
        </>
      )}
    </div>
  );
}
