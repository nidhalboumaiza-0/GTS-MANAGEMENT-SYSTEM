"use client";

import * as React from "react";
import { Bell, CheckCheck, Circle } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { DropdownMenu as RadixDropdownMenu } from "radix-ui";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { markAllNotificationsReadAction, markNotificationReadAction } from "../actions";
import type { NotificationItem, NotificationsSummary } from "../types";

function NotificationListItem({
  item,
  isRead,
  onSelect,
}: {
  item: NotificationItem;
  isRead: boolean;
  onSelect: (item: NotificationItem) => void;
}) {
  const format = useFormatter();
  return (
    <RadixDropdownMenu.Item asChild>
      <Link
        href={item.link}
        onClick={() => onSelect(item)}
        className={cn(
          "flex flex-col gap-0.5 rounded-control px-2.5 py-2 text-start transition-colors hover:bg-muted focus:bg-muted focus:outline-none",
          !isRead && "bg-primary-subtle",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-xs font-medium text-foreground">{item.title}</span>
          {!isRead ? <Circle className="mt-0.5 size-2 shrink-0 fill-primary text-primary" aria-hidden="true" /> : null}
        </div>
        {item.body ? <p className="line-clamp-2 text-xs text-muted-foreground">{item.body}</p> : null}
        <time dateTime={item.createdAt} className="text-xs text-muted-foreground tabular-nums">
          {format.dateTime(new Date(item.createdAt), { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" })}
        </time>
      </Link>
    </RadixDropdownMenu.Item>
  );
}

function NotificationMenuHeader({
  unreadCount,
  busy,
  onMarkAllRead,
}: {
  unreadCount: number;
  busy: boolean;
  onMarkAllRead: () => void;
}) {
  const t = useTranslations("notifications");
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border px-2 pb-2">
      <span className="text-sm font-semibold text-foreground">{t("title")}</span>
      {unreadCount > 0 ? (
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onMarkAllRead}>
          <CheckCheck className="size-3.5" aria-hidden="true" />
          <span>{t("markAllRead")}</span>
        </Button>
      ) : null}
    </div>
  );
}

function NotificationMenuBody(p: {
  items: NotificationItem[];
  unreadCount: number;
  clearedAll: boolean;
  localReadIds: Set<string>;
  busy: boolean;
  onSelect: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
}) {
  const t = useTranslations("notifications");
  return (
    <RadixDropdownMenu.Content align="end" sideOffset={8} className="z-dropdown w-80 max-w-full rounded-card border border-border bg-surface p-2 text-start shadow-md">
      <NotificationMenuHeader unreadCount={p.unreadCount} busy={p.busy} onMarkAllRead={p.onMarkAllRead} />
      {p.items.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5 px-3 py-6 text-center text-xs text-muted-foreground">
          <Bell className="size-5 text-muted-foreground" aria-hidden="true" />
          <p>{t("empty")}</p>
        </div>
      ) : (
        <div className="max-h-96 space-y-1 overflow-y-auto pt-1.5">
          {p.items.map((item) => (
            <NotificationListItem key={item.id} item={item} isRead={p.clearedAll || Boolean(item.readAt) || p.localReadIds.has(item.id)} onSelect={p.onSelect} />
          ))}
        </div>
      )}
    </RadixDropdownMenu.Content>
  );
}

export function NotificationBell({ initialSummary }: { initialSummary: NotificationsSummary }) {
  const t = useTranslations("notifications");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [localReadIds, setLocalReadIds] = React.useState<Set<string>>(() => new Set());
  const [clearedAll, setClearedAll] = React.useState(false);
  const newlyRead = initialSummary.items.filter((x) => !x.readAt && localReadIds.has(x.id)).length;
  const unreadCount = clearedAll ? 0 : Math.max(0, initialSummary.unreadCount - newlyRead);

  async function handleSelect(item: NotificationItem) {
    setOpen(false);
    if (item.readAt || localReadIds.has(item.id)) return;
    setLocalReadIds((prev) => new Set([...prev, item.id]));
    await markNotificationReadAction({ notificationId: item.id, locale });
    router.refresh();
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0 || busy) return;
    setBusy(true);
    const res = await markAllNotificationsReadAction({ locale });
    setBusy(false);
    if (!res.errorKey) {
      setClearedAll(true);
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <RadixDropdownMenu.Root open={open} onOpenChange={setOpen}>
      <RadixDropdownMenu.Trigger asChild>
        <Button type="button" variant="outline" size="icon" aria-label={t("bellLabel", { count: unreadCount })} className="relative">
          <Bell className="size-4" aria-hidden="true" />
          <span role="status" aria-atomic="true" className={cn("absolute -top-1 -end-1 inline-flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-xs font-semibold leading-4 text-danger-foreground tabular-nums", unreadCount === 0 && "sr-only")}>
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        </Button>
      </RadixDropdownMenu.Trigger>
      <RadixDropdownMenu.Portal>
        <NotificationMenuBody items={initialSummary.items} unreadCount={unreadCount} clearedAll={clearedAll} localReadIds={localReadIds} busy={busy} onSelect={handleSelect} onMarkAllRead={handleMarkAllRead} />
      </RadixDropdownMenu.Portal>
    </RadixDropdownMenu.Root>
  );
}
