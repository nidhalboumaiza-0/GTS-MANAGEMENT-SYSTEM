"use client";

import * as React from "react";
import { Mail, MailOpen, Paperclip, RotateCcw, Sparkles } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { toggleEmailReadAction } from "../actions";
import { undoEmailAiChangeAction } from "../ai/actions";
import type { EmailAiChangeItem, EmailListItem } from "../types";
import { EmailBodyViewer } from "./email-body-viewer";
import { ImportanceBadge } from "./importance-badge";
import { SkippedAttachmentsBadge } from "./skipped-attachments-badge";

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

function EmailAiChangesBlock({
  changes,
  canEdit,
  onUndo,
  undoingId,
}: {
  changes: EmailAiChangeItem[];
  canEdit: boolean;
  onUndo: (id: string) => void;
  undoingId: string | null;
}) {
  const t = useTranslations("emails");
  if (changes.length === 0) return null;

  return (
    <div className="space-y-1.5 rounded-control border border-border bg-surface-subtle p-2.5">
      {changes.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {c.appliedBy === "ai" ? (
              <Badge tone="info">
                <Sparkles className="size-3" aria-hidden="true" />
                <span>{t("aiBadge")}</span>
              </Badge>
            ) : null}
            <span className="font-medium text-foreground">{c.entity}.{c.field}: {String(c.afterValue ?? "")}</span>
            {c.undoneAt ? <Badge tone="neutral">{t("aiUndo.undone")}</Badge> : null}
          </div>
          {canEdit && !c.undoneAt ? (
            <Button type="button" size="sm" variant="outline" disabled={undoingId === c.id} onClick={() => onUndo(c.id)}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{t("aiUndo.button")}</span>
            </Button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function EmailRowHeader({
  email,
  dateLabel,
  toggling,
  onToggleExpand,
  onToggleRead,
}: {
  email: EmailListItem;
  dateLabel: string;
  toggling: boolean;
  onToggleExpand: () => void;
  onToggleRead: () => void;
}) {
  const t = useTranslations("emails");
  return (
    <CardHeader className="pb-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <button type="button" onClick={onToggleExpand} className="min-w-0 flex-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={email.isRead ? "neutral" : "info"}>{t(email.isRead ? "status.read" : "status.unread")}</Badge>
            {email.universityName ? <Badge tone="neutral">{email.universityName}</Badge> : null}
            {email.category ? <Badge tone="neutral">{t(`aiCategories.${email.category}`)}</Badge> : null}
            {email.reviewStatus === "auto_applied" ? (
              <Badge tone="info"><Sparkles className="size-3" aria-hidden="true" /><span>{t("aiBadge")}</span></Badge>
            ) : null}
            {email.matchedBy === "ai" ? (
              <Badge tone="info"><Sparkles className="size-3" aria-hidden="true" /><span>{t("aiMatch.linkedByAi")}</span></Badge>
            ) : null}
            <ImportanceBadge score={email.importance} reason={email.importanceReason} />
            <SkippedAttachmentsBadge meta={email.aiAttachmentMeta} />
            <CardTitle className="truncate text-base">{email.subject || t("noSubject")}</CardTitle>
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {email.senderName ? `${email.senderName} <${email.sender}>` : email.sender} · {dateLabel}
          </p>
        </button>
        <Button type="button" size="sm" variant="outline" disabled={toggling} onClick={onToggleRead}>
          {email.isRead ? <Mail className="size-3.5" aria-hidden="true" /> : <MailOpen className="size-3.5" aria-hidden="true" />}
          <span>{email.isRead ? t("actions.markUnread") : t("actions.markRead")}</span>
        </Button>
      </div>
    </CardHeader>
  );
}

export function StudentEmailRowCard({ email, canEdit }: { email: EmailListItem; canEdit: boolean }) {
  const t = useTranslations("emails");
  const locale = useLocale() as AppLocale;
  const format = useFormatter();
  const router = useRouter();
  const { toast } = useToast();
  const [expanded, setExpanded] = React.useState(!email.isRead || (email.aiChanges?.length ?? 0) > 0);
  const [toggling, setToggling] = React.useState(false);
  const [undoingId, setUndoingId] = React.useState<string | null>(null);
  const dateLabel = format.dateTime(new Date(email.receivedAt), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" });

  async function handleToggleRead() {
    setToggling(true);
    const res = await toggleEmailReadAction({ emailId: email.id, read: !email.isRead, locale });
    setToggling(false);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else router.refresh();
  }

  async function handleUndo(changeId: string) {
    setUndoingId(changeId);
    const res = await undoEmailAiChangeAction({ changeId, locale });
    setUndoingId(null);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else {
      toast({ title: t("aiUndo.success"), tone: "success" });
      router.refresh();
    }
  }

  return (
    <Card className={cn(!email.isRead && "border-primary-border")}>
      <EmailRowHeader
        email={email}
        dateLabel={dateLabel}
        toggling={toggling}
        onToggleExpand={() => setExpanded((v) => !v)}
        onToggleRead={handleToggleRead}
      />
      {expanded ? (
        <CardContent className="space-y-3 pt-1">
          {email.summary ? <p className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-foreground">{email.summary}</p> : null}
          <EmailAiChangesBlock changes={email.aiChanges ?? []} canEdit={canEdit} onUndo={handleUndo} undoingId={undoingId} />
          <EmailBodyViewer bodyText={email.bodyText} bodyPrunedAt={email.bodyPrunedAt} />
          <EmailAttachmentsList emailId={email.id} attachments={email.attachments} />
        </CardContent>
      ) : null}
    </Card>
  );
}
