"use client";

import * as React from "react";
import { ArrowLeft, Check, CircleHelp, Mail, MailOpen, School } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { DomainSuggestionBar } from "@/features/universities";
import { Link } from "@/i18n/navigation";
import type { EmailListItem } from "../../types";
import { ImportanceBadge } from "../importance-badge";
import { AiMarker } from "./ai-marker";
import { EmailAttachments } from "./email-attachments";
import { EmailChanges } from "./email-changes";
import { EmailKeyFacts } from "./email-key-facts";
import { EmailStatusBand } from "./email-status-band";
import { useMailDates } from "./mail-dates";
import { OriginalEmail } from "./original-email";

export interface EmailReadingPaneProps {
  email: EmailListItem;
  isRead: boolean;
  canEdit: boolean;
  /** Server time of the data, used as "today" so server and browser agree. */
  nowIso: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  onSetRead: (read: boolean) => void;
  onBack: () => void;
}

function SenderBlock({ email }: { email: EmailListItem }) {
  const t = useTranslations("emails");
  const { received } = useMailDates();
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-sm">
      <p className="flex min-w-0 flex-wrap gap-x-2 text-foreground">
        <span className="text-muted-foreground">{t("pane.from")}</span>
        <bdi className="font-semibold">{email.senderName ?? email.sender}</bdi>
        {email.senderName ? <bdi dir="ltr" className="min-w-0 break-all text-muted-foreground">{email.sender}</bdi> : null}
      </p>
      <p className="text-muted-foreground tabular-nums">{received(email.receivedAt)}</p>
    </div>
  );
}

function ReadState({ isRead }: { isRead: boolean }) {
  const t = useTranslations("emails.status");
  if (isRead) {
    return (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Check className="size-4 shrink-0" aria-hidden="true" />
        <span>{t("read")}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
      <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
      <span>{t("unread")}</span>
    </span>
  );
}

function ContextLine({ email, isRead }: { email: EmailListItem; isRead: boolean }) {
  const t = useTranslations("emails");
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <ReadState isRead={isRead} />
      {email.universityName ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <School className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <bdi>{email.universityName}</bdi>
        </span>
      ) : null}
      <ImportanceBadge score={email.importance} reason={email.importanceReason} />
      {email.matchedBy === "ai" ? <AiMarker label={t("aiMatch.linkedByAi")} /> : null}
    </div>
  );
}

function ToCheckNotice() {
  const t = useTranslations("emails.pane");
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground">
      <CircleHelp className="size-4 shrink-0 text-warning-fg" aria-hidden="true" />
      <span>{t("toCheck")}</span>
      <Link href="/emails/to-check" className="font-semibold text-primary underline underline-offset-4 hover:text-primary-hover">{t("toCheckLink")}</Link>
    </p>
  );
}

function PaneHeader({ email, isRead, headingRef, onSetRead }: Omit<EmailReadingPaneProps, "canEdit" | "nowIso" | "onBack">) {
  const t = useTranslations("emails");
  const ReadIcon = isRead ? Mail : MailOpen;
  return (
    <div className="space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h4 ref={headingRef} tabIndex={-1} className="max-w-prose min-w-0 flex-1 basis-72 text-xl leading-snug font-semibold text-balance break-words text-foreground outline-none">
          <bdi>{email.subject || t("noSubject")}</bdi>
        </h4>
        <Button type="button" variant="outline" size="sm" onClick={() => onSetRead(!isRead)}>
          <ReadIcon className="size-4" aria-hidden="true" />
          <span>{t(isRead ? "actions.markUnread" : "actions.markRead")}</span>
        </Button>
      </div>
      <SenderBlock email={email} />
      <ContextLine email={email} isRead={isRead} />
      {email.suggestedDomain ? <DomainSuggestionBar domain={email.suggestedDomain} emailId={email.id} /> : null}
      {email.reviewStatus === "to_check" ? <ToCheckNotice /> : null}
    </div>
  );
}

export function EmailReadingPane({ canEdit, nowIso, onBack, ...header }: EmailReadingPaneProps) {
  const t = useTranslations("emails.pane");
  const { email } = header;
  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={onBack} className="mb-2 xl:hidden">
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        <span>{t("back")}</span>
      </Button>
      <article data-slot="email-pane" className="overflow-hidden rounded-card border border-border bg-surface shadow-sm">
        <EmailStatusBand email={email} nowIso={nowIso} />
        <PaneHeader {...header} />
        <EmailKeyFacts email={email} />
        <EmailChanges changes={email.aiChanges ?? []} canEdit={canEdit} />
        <OriginalEmail email={email} />
        <EmailAttachments email={email} />
      </article>
    </>
  );
}
