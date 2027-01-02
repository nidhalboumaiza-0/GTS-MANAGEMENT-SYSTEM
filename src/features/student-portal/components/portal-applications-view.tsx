"use client";

import { Briefcase, Building2, CalendarDays, CheckCircle2, Clock, Send, XCircle } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBand } from "@/components/ui/status-band";
import { TONE_FILL } from "@/components/ui/tone";
import { cn } from "@/lib/utils";
import type { z } from "zod";
import type { portalApplicationsResponseSchema } from "../schemas";

type AppsList = z.infer<typeof portalApplicationsResponseSchema>["applications"];

function appStatusMeta(status: string, awaiting: boolean) {
  if (awaiting) return { tone: "warning" as const, icon: Clock, key: "inReview" };
  if (status === "accepted") return { tone: "success" as const, icon: CheckCircle2, key: "accepted" };
  if (status === "refused") return { tone: "danger" as const, icon: XCircle, key: "refused" };
  if (status === "submitted") return { tone: "info" as const, icon: Send, key: "submitted" };
  return { tone: "warning" as const, icon: Clock, key: status };
}

function ApplicationsSummaryBar({ applications }: { applications: AppsList }) {
  const t = useTranslations("portal.applications");
  const counts = {
    accepted: applications.filter((a) => !a.awaitingAgencyConfirmation && a.status === "accepted").length,
    submitted: applications.filter((a) => !a.awaitingAgencyConfirmation && a.status === "submitted").length,
    preparing: applications.filter((a) => a.awaitingAgencyConfirmation || a.status === "preparing").length,
    refused: applications.filter((a) => !a.awaitingAgencyConfirmation && a.status === "refused").length,
  };
  const pills = [
    { key: "accepted", count: counts.accepted, tone: "success" as const, icon: CheckCircle2, label: t("status.accepted") },
    { key: "submitted", count: counts.submitted, tone: "info" as const, icon: Send, label: t("status.submitted") },
    { key: "preparing", count: counts.preparing, tone: "warning" as const, icon: Clock, label: t("status.preparing") },
    { key: "refused", count: counts.refused, tone: "danger" as const, icon: XCircle, label: t("status.refused") },
  ].filter((p) => p.count > 0);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-foreground">
        <Briefcase className="size-3.5 text-primary" aria-hidden="true" />
        <span className="tabular-nums">{t("totalCount", { count: applications.length })}</span>
      </span>
      {pills.map(({ key, count, tone, icon: Icon, label }) => (
        <span key={key} className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", TONE_FILL[tone])}>
          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{label}</span>
          <span className="font-semibold tabular-nums">{count}</span>
        </span>
      ))}
    </div>
  );
}

function PortalApplicationCard({
  app,
  regionNames,
}: {
  app: AppsList[number];
  regionNames: Intl.DisplayNames;
}) {
  const t = useTranslations("portal.applications");
  const format = useFormatter();
  const { tone, icon } = appStatusMeta(app.status, app.awaitingAgencyConfirmation);
  const date = format.dateTime(new Date(`${app.appliedOn}T12:00:00Z`), { dateStyle: "medium" });
  const countryName = app.countryCode ? (regionNames.of(app.countryCode.toUpperCase()) ?? app.countryCode) : "";
  const location = app.city?.trim() || countryName;
  const KindIcon = app.institutionKind === "training_center" ? Briefcase : Building2;
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <StatusBand tone={tone} icon={icon} label={t(app.awaitingAgencyConfirmation ? "status.inReview" : `status.${app.status}`)} className="py-2" />
      <div className="flex flex-1 flex-col gap-3 px-5 py-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CountryLabel code={app.countryCode} name={location} size="sm" />
            <Badge tone="neutral"><KindIcon className="size-3 shrink-0" aria-hidden="true" /><span>{t(`institutionKinds.${app.institutionKind}`)}</span></Badge>
          </div>
          <h2 dir="auto" className="text-base font-semibold leading-snug text-foreground sm:text-lg">{app.universityName}</h2>
          {app.programName ? <p dir="auto" className="text-sm font-medium text-muted-foreground">{app.programName}</p> : null}
        </div>
        <div className="mt-auto flex items-center gap-1.5 border-t border-border pt-3 text-xs font-medium text-muted-foreground">
          <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
          <time dateTime={app.appliedOn} className="tabular-nums">{t("appliedOn", { date })}</time>
        </div>
      </div>
    </Card>
  );
}

export function PortalApplicationsView({ applications }: { applications: AppsList }) {
  const t = useTranslations("portal.applications");
  const locale = useLocale();
  const regionNames = new Intl.DisplayNames([locale], { type: "region" });

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      {applications.length === 0 ? (
        <EmptyState icon={<Briefcase className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <>
          <ApplicationsSummaryBar applications={applications} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {applications.map((app, idx) => <PortalApplicationCard key={`${app.universityName}-${idx}`} app={app} regionNames={regionNames} />)}
          </div>
        </>
      )}
    </div>
  );
}
