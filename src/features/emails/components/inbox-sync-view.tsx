"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Clock, Mail, RefreshCw } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { triggerManualSyncAction } from "../actions";
import type { InboxConfigStatus, SyncRunRecord } from "../types";

const STATUS_BADGE_MAP: Record<SyncRunRecord["status"], { tone: "success" | "warning" | "danger" | "neutral"; icon: typeof CheckCircle2 }> = {
  completed: { tone: "success", icon: CheckCircle2 },
  not_configured: { tone: "warning", icon: AlertCircle },
  failed: { tone: "danger", icon: AlertCircle },
  running: { tone: "neutral", icon: Clock },
};

function SyncRunRow({ run }: { run: SyncRunRecord }) {
  const t = useTranslations("emails");
  const format = useFormatter();
  const cfg = STATUS_BADGE_MAP[run.status];
  const Icon = cfg.icon;
  return (
    <tr>
      <td className="py-2 whitespace-nowrap text-foreground">
        {format.dateTime(new Date(run.startedAt), { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" })}
      </td>
      <td className="px-3 py-2">
        <Badge tone={cfg.tone}><Icon className="size-3" aria-hidden="true" /><span>{t(`inbox.runStatus.${run.status}`)}</span></Badge>
      </td>
      <td className="px-3 py-2 text-end tabular-nums">{format.number(run.fetched)}</td>
      <td className="px-3 py-2 text-end tabular-nums">{format.number(run.matched)}</td>
      <td className="px-3 py-2 text-end tabular-nums">{format.number(run.unmatched)}</td>
      <td className="px-3 py-2 text-end tabular-nums">{format.number(run.restricted)}</td>
      <td className="px-3 py-2 text-end tabular-nums">{format.number(run.pruned)}</td>
      <td className="px-3 py-2 max-w-xs truncate text-xs text-muted-foreground">{run.error ?? "—"}</td>
    </tr>
  );
}

function SyncRunsTable({ runs }: { runs: SyncRunRecord[] }) {
  const t = useTranslations("emails");
  if (runs.length === 0) {
    return <EmptyState icon={<Clock className="size-5" aria-hidden="true" />} title={t("inbox.emptyRunsTitle")} description={t("inbox.emptyRunsDesc")} />;
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("inbox.runsTitle")}</CardTitle></CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="py-2 text-start font-medium">{t("inbox.columns.startedAt")}</th>
              <th className="px-3 py-2 text-start font-medium">{t("inbox.columns.status")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("inbox.columns.fetched")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("inbox.columns.matched")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("inbox.columns.unmatched")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("inbox.columns.restricted")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("inbox.columns.pruned")}</th>
              <th className="px-3 py-2 text-start font-medium">{t("inbox.columns.error")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">{runs.map((r) => <SyncRunRow key={r.id} run={r} />)}</tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function InboxStatusCard({
  status,
  syncing,
  onSyncNow,
}: {
  status: InboxConfigStatus;
  syncing: boolean;
  onSyncNow: () => void;
}) {
  const t = useTranslations("emails");
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{t("inbox.title")}</CardTitle>
              <Badge tone={status.configured ? "success" : "warning"}>
                <Mail className="size-3" aria-hidden="true" />
                <span>{status.configured ? t("inbox.configuredBadge") : t("inbox.notConfiguredBadge")}</span>
              </Badge>
            </div>
            <CardDescription>{t("inbox.description", { months: status.retentionMonths })}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline"><Link href="/emails">{t("inbox.openQueueLink")}</Link></Button>
            <Button type="button" disabled={syncing} onClick={onSyncNow}>
              <RefreshCw className={syncing ? "size-4 animate-spin" : "size-4"} aria-hidden="true" />
              <span>{syncing ? t("inbox.syncingButton") : t("inbox.syncNowButton")}</span>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground" dir="ltr">
          {status.configured && status.inboxEmailMasked ? `imap.gmail.com:993 (TLS read-only) · ${status.inboxEmailMasked}` : t("inbox.notConfiguredNotice")}
        </p>
      </CardContent>
    </Card>
  );
}

export function InboxSyncView({ status, runs }: { status: InboxConfigStatus; runs: SyncRunRecord[] }) {
  const t = useTranslations("emails");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [syncing, setSyncing] = React.useState(false);

  async function handleSyncNow() {
    setSyncing(true);
    const res = await triggerManualSyncAction({ locale });
    setSyncing(false);
    if (res.errorKey === "syncAlreadyRunning") return toast({ title: t("errors.syncAlreadyRunning"), tone: "warning" });
    if (res.errorKey || !res.result) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    if (res.result.status === "not_configured") toast({ title: t("inbox.notConfiguredToast"), tone: "warning" });
    else if (res.result.status === "failed") toast({ title: res.result.error ?? t("errors.actionFailed"), tone: "danger" });
    else toast({ title: t("inbox.syncDoneToast", { fetched: res.result.fetched, matched: res.result.matched }), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <InboxStatusCard status={status} syncing={syncing} onSyncNow={handleSyncNow} />
      <SyncRunsTable runs={runs} />
    </div>
  );
}
