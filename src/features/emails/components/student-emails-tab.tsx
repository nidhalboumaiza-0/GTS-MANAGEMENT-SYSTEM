"use client";

import * as React from "react";
import { CheckCheck, ListTodo, Mail, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import type { EmailListItem, StudentEmailsBundle, StudentMailFilter } from "../types";
import { EmailList } from "./mail/email-list";
import { EmailReadingPane } from "./mail/email-reading-pane";
import { MailFilters, MailHeader, MailPager } from "./mail/mail-toolbar";
import { useMailList } from "./mail/use-mail-list";
import { useMarkReadWhenOpened, useOpenEmail } from "./mail/use-open-email";
import { useIsReadLookup, useReadMarkers, useUnreadCount } from "./use-read-markers";

const EMPTY_FILTER_ICONS = { all: Mail, unread: CheckCheck, todo: ListTodo } as const;

function EmptyFilter({ filter }: { filter: StudentMailFilter }) {
  const t = useTranslations("emails.list");
  const Icon = EMPTY_FILTER_ICONS[filter];
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-muted-foreground">
      <Icon className="size-5" aria-hidden="true" />
      <p>{t(`empty.${filter}`)}</p>
    </div>
  );
}

function StudentMailbox({ studentId, fromPage, canEdit }: { studentId: string; fromPage: StudentEmailsBundle; canEdit: boolean }) {
  const t = useTranslations("emails");
  const { bundle, filter, busy, show } = useMailList(studentId, fromPage);
  const unreadCount = useUnreadCount(studentId, fromPage);
  const isRead = useIsReadLookup(bundle.loadedAt);
  const { setRead, markAllRead } = useReadMarkers(studentId);
  const { opened, shown, open, close, headingRef } = useOpenEmail(bundle.items, fromPage.focused);
  const [announcement, setAnnouncement] = React.useState("");
  const markRead = React.useCallback((email: EmailListItem) => void setRead(email, true), [setRead]);
  const stopTimer = useMarkReadWhenOpened(opened, opened ? isRead(opened) : true, markRead);

  async function handleSetRead(email: EmailListItem, read: boolean) {
    stopTimer(email.id);
    const saved = await setRead(email, read);
    if (saved) setAnnouncement(t(read ? "read.markedRead" : "read.markedUnread"));
  }

  return (
    <div className="space-y-4">
      <MailHeader total={bundle.totalAll} unreadCount={unreadCount} onMarkAllRead={() => markAllRead(bundle.items)} />
      <div className="flex items-start gap-5">
        <div className={cn("w-full overflow-y-auto rounded-card border border-border bg-surface shadow-sm xl:sticky xl:top-mail-list-top xl:max-h-mail-list-max-h xl:w-mail-list xl:shrink-0", opened && "hidden xl:block")}>
          <MailFilters value={filter} unreadCount={unreadCount} onChange={(next) => show(next, 1)} />
          {bundle.items.length > 0 ? (
            <EmailList items={bundle.items} selectedId={shown?.id ?? null} isRead={isRead} busy={busy} onOpen={open} />
          ) : (
            <EmptyFilter filter={bundle.filter} />
          )}
          <MailPager bundle={bundle} disabled={busy} onChange={(page) => show(filter, page)} />
        </div>
        {shown ? (
          <div className={cn("min-w-0 flex-1", !opened && "hidden xl:block")}>
            <EmailReadingPane
              key={shown.id}
              email={shown}
              isRead={isRead(shown)}
              canEdit={canEdit}
              nowIso={bundle.loadedAt}
              headingRef={headingRef}
              onSetRead={(read) => handleSetRead(shown, read)}
              onBack={close}
            />
          </div>
        ) : null}
      </div>
      <p role="status" className="sr-only">{announcement}</p>
    </div>
  );
}

export function StudentEmailsTab({
  studentId,
  bundle,
  canEdit = true,
}: {
  studentId: string;
  bundle: StudentEmailsBundle;
  canEdit?: boolean;
}) {
  const t = useTranslations("emails");
  if (bundle.failed) {
    return <EmptyState icon={<TriangleAlert className="size-5" aria-hidden="true" />} title={t("list.loadFailed")} description={t("list.loadFailedHint")} />;
  }
  if (bundle.totalAll === 0) {
    return <EmptyState icon={<Mail className="size-5" aria-hidden="true" />} title={t("studentTab.emptyTitle")} description={t("studentTab.emptyDescription")} />;
  }
  return <StudentMailbox studentId={studentId} fromPage={bundle} canEdit={canEdit} />;
}

/** Live unread counter for the tab label; renders nothing when everything is read. */
export function StudentUnreadCount({ studentId, bundle }: { studentId: string; bundle: StudentEmailsBundle }) {
  const t = useTranslations("emails");
  const count = useUnreadCount(studentId, bundle);
  if (count === 0) return null;
  return (
    <span className="ms-1 inline-flex min-w-5 items-center justify-center rounded-badge bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{t("studentTab.unreadCount", { count })}</span>
    </span>
  );
}
