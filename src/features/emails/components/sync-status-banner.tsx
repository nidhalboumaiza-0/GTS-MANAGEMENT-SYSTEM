"use client";

import * as React from "react";
import { AlertTriangle, Clock, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { SyncHealthStatus } from "../sync-status";

const DISMISS_EVENT = "gts-sync-banner-change";

function readDismissed(storageKey: string): boolean {
  try {
    return window.sessionStorage.getItem(storageKey) === "1";
  } catch {
    return false;
  }
}

function subscribeDismiss(cb: () => void) {
  window.addEventListener(DISMISS_EVENT, cb);
  return () => window.removeEventListener(DISMISS_EVENT, cb);
}

export function LastRunStatusLine({ status }: { status: SyncHealthStatus }) {
  const t = useTranslations("emails.syncStatus");
  const format = useFormatter();
  const text = status.lastSuccessAt
    ? t("lastSuccess", {
        date: format.dateTime(new Date(status.lastSuccessAt), {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Africa/Tunis",
        }),
      })
    : t("neverSucceeded");
  return (
    <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}

export function SyncStatusBanner({
  status,
  isAdmin,
  dismissKey = "gts-sync-banner-dismissed",
}: {
  status: SyncHealthStatus;
  isAdmin: boolean;
  dismissKey?: string;
}) {
  const t = useTranslations("emails.syncStatus");
  const storageKey = `${dismissKey}:${status.reason}:${status.lastRunAt ?? "none"}`;
  const dismissed = React.useSyncExternalStore(
    subscribeDismiss,
    () => readDismissed(storageKey),
    () => false,
  );
  if (status.reason === "none" || dismissed) return null;

  const isFailed = status.reason === "last_run_failed";
  const toneClass = isFailed
    ? "border-danger-border bg-danger-bg text-danger-fg"
    : "border-warning-border bg-warning-bg text-warning-fg";
  const dismiss = () => {
    try {
      window.sessionStorage.setItem(storageKey, "1");
      window.dispatchEvent(new Event(DISMISS_EVENT));
    } catch { /* ignore */ }
  };

  return (
    <div role="alert" className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-2.5 text-sm ${toneClass}`}>
      <div className="flex min-w-0 items-center gap-2">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        <span className="font-medium">{isFailed ? t("bannerFailed") : t("bannerStale")}</span>
        {isAdmin ? (
          <Link href="/config/inbox" className="underline underline-offset-2 hover:opacity-80">
            {t("openInboxConfig")}
          </Link>
        ) : null}
      </div>
      <Button type="button" variant="ghost" size="icon" aria-label={t("dismiss")} onClick={dismiss} className="size-7 shrink-0">
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
