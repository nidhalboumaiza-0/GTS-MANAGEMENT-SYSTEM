"use client";

import { Briefcase, CalendarDays, CheckCircle2, Clock, Send, XCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBand } from "@/components/ui/status-band";
import type { z } from "zod";
import type { portalApplicationsResponseSchema } from "../schemas";

type AppsList = z.infer<typeof portalApplicationsResponseSchema>["applications"];

function appStatusMeta(status: string, awaiting: boolean) {
  if (awaiting) return { tone: "warning" as const, icon: Clock };
  if (status === "accepted") return { tone: "success" as const, icon: CheckCircle2 };
  if (status === "refused") return { tone: "danger" as const, icon: XCircle };
  if (status === "submitted") return { tone: "info" as const, icon: Send };
  return { tone: "warning" as const, icon: Clock };
}

export function PortalApplicationsView({ applications }: { applications: AppsList }) {
  const t = useTranslations("portal.applications");
  const format = useFormatter();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      {applications.length === 0 ? (
        <EmptyState icon={<Briefcase className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {applications.map((app, idx) => {
            const { tone, icon } = appStatusMeta(app.status, app.awaitingAgencyConfirmation);
            const date = format.dateTime(new Date(`${app.appliedOn}T12:00:00Z`), { dateStyle: "medium" });
            return (
              <Card key={`${app.universityName}-${idx}`} className="overflow-hidden">
                <StatusBand tone={tone} icon={icon} label={t(app.awaitingAgencyConfirmation ? "status.inReview" : `status.${app.status}`)} className="py-2" />
                <div className="space-y-3 px-5 py-4">
                  <div className="space-y-1.5">
                    <CountryLabel code={app.countryCode} name={app.city ?? ""} size="sm" />
                    <h2 className="text-lg font-semibold leading-snug text-foreground">{app.universityName}</h2>
                    {app.programName ? <p className="text-sm font-medium text-muted-foreground">{app.programName}</p> : null}
                  </div>
                  <div className="flex items-center gap-1.5 border-t border-border pt-3 text-xs font-medium text-muted-foreground">
                    <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
                    <time dateTime={app.appliedOn} className="tabular-nums">{t("appliedOn", { date })}</time>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
