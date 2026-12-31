"use client";

import { ArrowRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Link } from "@/i18n/navigation";
import type { SuperAdminAgencySummary } from "../types";

function AgencyMobileList({ agencies }: { agencies: SuperAdminAgencySummary[] }) {
  const t = useTranslations("superAdmin");
  return (
    <ul className="divide-y divide-border md:hidden">
      {agencies.map((a) => (
        <li key={a.id}>
          <Link href={`/super-admin/agencies/${a.id}`} className="block space-y-2.5 p-4 hover:bg-surface-subtle/50">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="size-3 shrink-0 rounded-full border border-border" style={{ backgroundColor: a.primaryColor }} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{a.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{a.saasName}</p>
                </div>
              </div>
              <Badge tone={a.onboardingCompleted ? "success" : "warning"}>
                {t(a.onboardingCompleted ? "badges.configured" : "badges.pendingOnboarding")}
              </Badge>
            </div>
            <p className="text-xs tabular-nums text-muted-foreground">
              {t("agencies.richCounts", { dirs: a.directorsCount, emps: a.employeesCount, students: a.studentsCount, apps: a.applicationsCount })}
            </p>
            <ProgressBar value={a.completionRate} max={100} label={t("agencies.completionRate")} tone={a.completionRate >= 70 ? "success" : "primary"} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function AgencyTableRow({ a }: { a: SuperAdminAgencySummary }) {
  const t = useTranslations("superAdmin");
  const format = useFormatter();

  return (
    <tr className="transition-colors duration-fast hover:bg-surface-subtle/50">
      <td className="px-4 py-3">
        <Link href={`/super-admin/agencies/${a.id}`} className="flex items-center gap-2.5 hover:text-primary">
          <span className="size-3 shrink-0 rounded-full border border-border" style={{ backgroundColor: a.primaryColor }} aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{a.name}</p>
            <p className="truncate text-xs text-muted-foreground">{a.saasName}</p>
          </div>
        </Link>
      </td>
      <td className="px-3 py-3">
        <Badge tone={a.onboardingCompleted ? "success" : "warning"}>
          {t(a.onboardingCompleted ? "badges.configured" : "badges.pendingOnboarding")}
        </Badge>
      </td>
      <td className="px-3 py-3 text-end tabular-nums">{format.number(a.directorsCount)}</td>
      <td className="px-3 py-3 text-end tabular-nums">{format.number(a.employeesCount)}</td>
      <td className="px-3 py-3 text-end font-semibold tabular-nums">{format.number(a.studentsCount)}</td>
      <td className="px-3 py-3 text-end tabular-nums">{format.number(a.applicationsCount)}</td>
      <td className="px-3 py-3 text-end tabular-nums">{format.number(a.visaFilesCount)}</td>
      <td className="min-w-36 px-4 py-3">
        <div className="flex items-center gap-2">
          <ProgressBar value={a.completionRate} max={100} showValue={false} tone={a.completionRate >= 70 ? "success" : "primary"} />
          <span className="w-10 shrink-0 text-end text-xs font-medium tabular-nums text-muted-foreground">{a.completionRate}%</span>
        </div>
      </td>
    </tr>
  );
}

function AgencyDesktopTable({ agencies }: { agencies: SuperAdminAgencySummary[] }) {
  const t = useTranslations("superAdmin");
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full text-start text-sm">
        <thead className="border-b border-border bg-surface-subtle/50 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 text-start font-medium">{t("leaderboard.agency")}</th>
            <th className="px-3 py-2.5 text-start font-medium">{t("leaderboard.status")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("nav.directors")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("nav.employees")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("nav.students")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("kpis.applications")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("leaderboard.visa")}</th>
            <th className="px-4 py-2.5 text-start font-medium">{t("agencies.completionRate")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {agencies.map((a) => <AgencyTableRow key={a.id} a={a} />)}
        </tbody>
      </table>
    </div>
  );
}

export function SuperAdminAgenciesLeaderboard({ agencies }: { agencies: SuperAdminAgencySummary[] }) {
  const t = useTranslations("superAdmin");
  const sorted = [...agencies].sort((a, b) => b.studentsCount - a.studentsCount);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="text-base">{t("overview.agenciesHeading")}</CardTitle>
        <Link href="/super-admin/agencies" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <span>{t("overview.seeAll")}</span>
          <ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden="true" />
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        {sorted.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{t("common.empty")}</p>
        ) : (
          <>
            <AgencyMobileList agencies={sorted} />
            <AgencyDesktopTable agencies={sorted} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
