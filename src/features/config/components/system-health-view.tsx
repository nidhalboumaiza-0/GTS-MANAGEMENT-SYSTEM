"use client";

import { AlertTriangle, CheckCircle2, HardDrive, HeartPulse, Mail, Mic, Sparkles, XCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SystemHealthData } from "../system-health-queries";

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(2);
}

function StatusToneBadge({ status }: { status: string }) {
  const t = useTranslations("config.health");
  const isOk = status === "completed";
  const isWarn = status === "not_configured" || status === "running";
  const tone = isOk ? "success" : isWarn ? "warning" : "danger";
  const Icon = isOk ? CheckCircle2 : isWarn ? AlertTriangle : XCircle;
  const labelKey = isOk ? "statusCompleted" : status === "not_configured" ? "statusNotConfigured" : status === "running" ? "statusRunning" : "statusFailed";
  return (
    <Badge tone={tone}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{t(labelKey)}</span>
    </Badge>
  );
}

function HealthKpiGrid({ data }: { data: SystemHealthData }) {
  const t = useTranslations("config.health");
  const format = useFormatter();
  const spendText = format.number(data.aiBudget.spendUsd, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const budgetText = format.number(data.aiBudget.budgetUsd, { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const syncDate = data.lastSync ? format.dateTime(new Date(data.lastSync.startedAt), { dateStyle: "short", timeStyle: "short" }) : t("never");
  const digestDate = data.lastDigest ? format.dateTime(new Date(data.lastDigest.createdAt), { dateStyle: "short", timeStyle: "short" }) : t("never");

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm text-muted-foreground"><Mail className="size-4" aria-hidden="true" /><span>{t("lastSyncTitle")}</span></CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {data.lastSync ? <StatusToneBadge status={data.lastSync.status} /> : <Badge tone="neutral">{t("never")}</Badge>}
          <p className="text-sm font-medium text-foreground tabular-nums">{syncDate}</p>
          {data.lastSync ? <p className="text-xs text-muted-foreground tabular-nums">{t("syncCounts", { fetched: data.lastSync.fetched, matched: data.lastSync.matched, failed: data.lastSync.failed })}</p> : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm text-muted-foreground"><HeartPulse className="size-4" aria-hidden="true" /><span>{t("lastDigestTitle")}</span></CardTitle></CardHeader>
        <CardContent className="space-y-1.5">
          <p className="text-sm font-medium text-foreground tabular-nums">{digestDate}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{data.lastDigest ? t("digestRecipients", { count: data.lastDigest.recipientCount }) : t("noDigestYet")}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm text-muted-foreground"><Sparkles className="size-4" aria-hidden="true" /><span>{t("aiBudgetTitle")}</span></CardTitle></CardHeader>
        <CardContent className="space-y-1.5">
          <p className="text-lg font-semibold tabular-nums text-foreground" dir="ltr">{spendText} / {budgetText}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{t("aiBudgetPercent", { percent: data.aiBudget.percent, month: data.aiBudget.month })}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm text-muted-foreground"><Mic className="size-4" aria-hidden="true" /><span>{t("voiceTitle")}</span></CardTitle></CardHeader>
        <CardContent className="space-y-1.5">
          <p className="text-lg font-semibold tabular-nums text-foreground">{t("voiceMinutes", { minutes: format.number(data.voiceMinutesThisMonth) })}</p>
          <p className="text-xs text-muted-foreground">{t("voiceSubtitle")}</p>
        </CardContent>
      </Card>
    </div>
  );
}

function StorageSummaryCard({ storage }: { storage: SystemHealthData["storage"] }) {
  const t = useTranslations("config.health");
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><HardDrive className="size-4 text-primary" aria-hidden="true" /><span>{t("storageTitle")}</span></CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-control border border-border bg-surface-subtle p-3">
          <p className="text-xs text-muted-foreground">{t("storageTotal")}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground" dir="ltr">{formatMb(storage.totalBytes)} MB</p>
        </div>
        <div className="rounded-control border border-border bg-surface-subtle p-3">
          <p className="text-xs text-muted-foreground">{t("storageDocuments")}</p>
          <p className="mt-1 font-medium tabular-nums text-foreground" dir="ltr">{storage.documentFilesCount} · {formatMb(storage.documentFilesBytes)} MB</p>
        </div>
        <div className="rounded-control border border-border bg-surface-subtle p-3">
          <p className="text-xs text-muted-foreground">{t("storageTemplates")}</p>
          <p className="mt-1 font-medium tabular-nums text-foreground" dir="ltr">{storage.pdfTemplatesCount} · {formatMb(storage.pdfTemplatesBytes)} MB</p>
        </div>
        <div className="rounded-control border border-border bg-surface-subtle p-3">
          <p className="text-xs text-muted-foreground">{t("storageOrphanTemplates")}</p>
          <p className="mt-1 font-medium tabular-nums text-foreground" dir="ltr">{storage.orphanTemplatesCount} · {formatMb(storage.orphanTemplatesBytes)} MB</p>
        </div>
      </CardContent>
    </Card>
  );
}

function JobErrorsCard({ errors }: { errors: SystemHealthData["recentErrors"] }) {
  const t = useTranslations("config.health");
  const format = useFormatter();
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{t("recentErrorsTitle")}</CardTitle></CardHeader>
      <CardContent>
        {errors.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-success-fg" aria-hidden="true" /><span>{t("noErrors")}</span></p>
        ) : (
          <ul className="divide-y divide-border">
            {errors.map((err) => {
              const localized = err.messageKey ? t(`errorMessages.${err.messageKey}`) : err.message;
              return (
                <li key={err.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2"><StatusToneBadge status={err.status} /><span className="text-xs tabular-nums text-muted-foreground">{format.dateTime(new Date(err.startedAt), { dateStyle: "short", timeStyle: "short" })}</span></div>
                    <p className="break-words text-sm text-foreground" dir={err.messageKey ? undefined : "ltr"}>{localized}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function SystemHealthView({ data }: { data: SystemHealthData }) {
  const t = useTranslations("config.health");
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-foreground">{t("heading")}</h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <HealthKpiGrid data={data} />
      <StorageSummaryCard storage={data.storage} />
      <JobErrorsCard errors={data.recentErrors} />
    </div>
  );
}
