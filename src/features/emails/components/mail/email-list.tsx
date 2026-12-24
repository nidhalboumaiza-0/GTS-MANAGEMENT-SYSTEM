"use client";

import * as React from "react";
import { Paperclip } from "lucide-react";
import { useTranslations } from "next-intl";
import { TONE_FILL, TONE_TEXT } from "@/components/ui/tone";
import { cn } from "@/lib/utils";
import type { EmailListItem } from "../../types";
import { getCategoryStyle } from "./category-style";
import { useMailDates } from "./mail-dates";

function AttachmentCount({ count }: { count: number }) {
  const t = useTranslations("emails.pane");
  if (count === 0) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5">
      <Paperclip className="size-3" aria-hidden="true" />
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{t("attachmentsTitle", { count })}</span>
    </span>
  );
}

function CategoryLine({ email }: { email: EmailListItem }) {
  const t = useTranslations("emails");
  const { day } = useMailDates();
  const style = getCategoryStyle(email.category);
  const label = email.category ? t(`aiCategories.${email.category}`) : t("pane.notSorted");
  return (
    <span className="flex flex-wrap items-center gap-x-2 text-xs">
      <span className={cn("font-semibold", TONE_TEXT[style.tone])}>{label}</span>
      {email.deadline ? <span className="text-muted-foreground">{t(`keyDate.${style.dateKind}`, { date: day(email.deadline, "medium") })}</span> : null}
    </span>
  );
}

function EmailRow({ email, isRead, isSelected, onOpen }: { email: EmailListItem; isRead: boolean; isSelected: boolean; onOpen: () => void }) {
  const t = useTranslations("emails");
  const { receivedShort } = useMailDates();
  const style = getCategoryStyle(email.category);
  const Icon = style.icon;
  return (
    <button
      type="button"
      data-email-row={email.id}
      aria-current={isSelected ? "true" : undefined}
      onClick={onOpen}
      className={cn(
        "flex w-full gap-3 px-4 py-3 text-start transition-colors duration-fast outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        "hover:bg-muted",
        isSelected && "xl:bg-primary-subtle",
      )}
    >
      <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-control border", TONE_FILL[style.tone])}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <bdi className="min-w-0 flex-1 truncate">{email.senderName ?? email.sender}</bdi>
          <AttachmentCount count={email.attachments.length} />
          <span className="shrink-0 tabular-nums">{receivedShort(email.receivedAt)}</span>
          {isRead ? null : (
            <span className="size-2 shrink-0 rounded-full bg-primary"><span className="sr-only">{t("status.unread")}</span></span>
          )}
        </span>
        <span className={cn("line-clamp-2 text-sm leading-snug break-words", isRead ? "text-foreground" : "font-semibold text-foreground")}>
          <bdi>{email.subject || t("noSubject")}</bdi>
        </span>
        <CategoryLine email={email} />
      </span>
    </button>
  );
}

/** Arrow keys, Home and End move between rows; Enter opens the row, as any button. */
function moveFocus(event: React.KeyboardEvent<HTMLUListElement>) {
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-email-row]")];
  const current = rows.indexOf(document.activeElement as HTMLButtonElement);
  if (current === -1) return;
  const targets: Record<string, number> = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: rows.length - 1 };
  const next = rows[targets[event.key] ?? -1];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

export function EmailList({
  items,
  selectedId,
  isRead,
  busy,
  onOpen,
}: {
  items: EmailListItem[];
  selectedId: string | null;
  isRead: (email: EmailListItem) => boolean;
  busy: boolean;
  onOpen: (email: EmailListItem) => void;
}) {
  const t = useTranslations("emails");
  return (
    <ul data-slot="email-list" aria-label={t("studentTab.title")} aria-busy={busy} onKeyDown={moveFocus} className={cn("divide-y divide-border transition-opacity duration-fast", busy && "opacity-60")}>
      {items.map((email) => (
        <li key={email.id}>
          <EmailRow email={email} isRead={isRead(email)} isSelected={email.id === selectedId} onOpen={() => onOpen(email)} />
        </li>
      ))}
    </ul>
  );
}
