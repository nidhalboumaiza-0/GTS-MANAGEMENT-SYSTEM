"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { SuperAdminAgencySummary } from "../queries";
import { CreateDirectorDialog } from "./create-director-dialog";

export function SuperAdminAgenciesView({ agencies }: { agencies: SuperAdminAgencySummary[] }) {
  const t = useTranslations("superAdmin");
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("agencies.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("agencies.subtitle")}</p>
        </div>
        <CreateDirectorDialog />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {agencies.map((a) => (
          <Link key={a.id} href={`/super-admin/agencies/${a.id}`} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="h-full transition-colors duration-fast hover:border-primary-border">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="size-4 shrink-0 rounded-full border border-border" style={{ backgroundColor: a.primaryColor }} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{a.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{a.saasName}</p>
                    </div>
                  </div>
                  <Badge tone={a.onboardingCompleted ? "success" : "warning"}>
                    {t(a.onboardingCompleted ? "badges.configured" : "badges.pendingOnboarding")}
                  </Badge>
                </div>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {t("agencies.counts", { dirs: a.directorsCount, emps: a.employeesCount, students: a.studentsCount })}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
