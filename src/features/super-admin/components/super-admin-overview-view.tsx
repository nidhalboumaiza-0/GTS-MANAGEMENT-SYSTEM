"use client";

import { ArrowRight, Building2, GraduationCap, UserCog, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { SuperAdminAgencySummary } from "../queries";
import { CreateDirectorDialog } from "./create-director-dialog";

function KpiCard({ href, icon: Icon, label, value }: { href: string; icon: typeof Building2; label: string; value: number }) {
  return (
    <Link href={href} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="transition-colors duration-fast hover:border-primary-border">
        <CardContent className="flex items-center justify-between gap-3 p-5">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="text-2xl font-semibold tabular-nums text-foreground">{value}</p>
          </div>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-subtle text-primary" aria-hidden="true">
            <Icon className="size-5" />
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}

function RecentAgenciesCard({ agencies }: { agencies: SuperAdminAgencySummary[] }) {
  const t = useTranslations("superAdmin");
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="text-base">{t("overview.agenciesHeading")}</CardTitle>
        <Link href="/super-admin/agencies" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <span>{t("overview.seeAll")}</span>
          <ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden="true" />
        </Link>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {agencies.slice(0, 8).map((a) => (
            <li key={a.id}>
              <Link href={`/super-admin/agencies/${a.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:bg-surface-subtle/50">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="size-3 shrink-0 rounded-full border border-border" style={{ backgroundColor: a.primaryColor }} aria-hidden="true" />
                  <span className="truncate font-medium text-foreground">{a.name}</span>
                  {!a.onboardingCompleted ? <Badge tone="warning">{t("badges.pendingOnboarding")}</Badge> : null}
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">{t("agencies.counts", { dirs: a.directorsCount, emps: a.employeesCount, students: a.studentsCount })}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function SuperAdminOverviewView({
  totals,
  agencies,
}: {
  totals: { agencies: number; directors: number; employees: number; students: number };
  agencies: SuperAdminAgencySummary[];
}) {
  const t = useTranslations("superAdmin");
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("overview.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("overview.subtitle")}</p>
        </div>
        <CreateDirectorDialog />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <KpiCard href="/super-admin/agencies" icon={Building2} label={t("nav.agencies")} value={totals.agencies} />
        <KpiCard href="/super-admin/directors" icon={UserCog} label={t("nav.directors")} value={totals.directors} />
        <KpiCard href="/super-admin/employees" icon={Users} label={t("nav.employees")} value={totals.employees} />
        <KpiCard href="/super-admin/students" icon={GraduationCap} label={t("nav.students")} value={totals.students} />
      </div>
      <RecentAgenciesCard agencies={agencies} />
    </div>
  );
}
