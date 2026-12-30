"use client";

import { Briefcase, CheckCircle2, Clock, XCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import type { z } from "zod";
import type { portalApplicationsResponseSchema } from "../schemas";

type AppsList = z.infer<typeof portalApplicationsResponseSchema>["applications"];

function appStatusMeta(status: string) {
  if (status === "accepted") return { tone: "success" as const, icon: CheckCircle2 };
  if (status === "refused") return { tone: "danger" as const, icon: XCircle };
  return { tone: "info" as const, icon: Clock };
}

export function PortalApplicationsView({ applications }: { applications: AppsList }) {
  const t = useTranslations("portal.applications");
  const format = useFormatter();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-base text-muted-foreground">{t("subtitle")}</p>
      </div>
      {applications.length === 0 ? (
        <EmptyState icon={<Briefcase className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <div className="space-y-4">
          {applications.map((app, idx) => {
            const { tone, icon: Icon } = appStatusMeta(app.status);
            const date = format.dateTime(new Date(`${app.appliedOn}T12:00:00Z`), { dateStyle: "medium" });
            return (
              <Card key={`${app.universityName}-${idx}`}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        <CountryLabel code={app.countryCode} name={app.city ?? ""} size="sm" />
                      </div>
                      <h2 className="text-lg font-semibold text-foreground">{app.universityName}</h2>
                      {app.programName ? <p className="text-sm text-muted-foreground">{app.programName}</p> : null}
                    </div>
                    <Badge tone={tone} className="gap-1">
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>{t(app.awaitingAgencyConfirmation ? "status.inReview" : `status.${app.status}`)}</span>
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{t("appliedOn", { date })}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
