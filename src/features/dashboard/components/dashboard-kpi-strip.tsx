"use client";

import { Archive, CheckCircle2, FolderOpen, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { buildStudentsHref, type StudentsFilterState } from "@/features/students";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { DashboardTotals } from "../types";

const KPI_DEFS: Array<{
  key: keyof DashboardTotals;
  status?: StudentsFilterState["status"];
  toneClass: string;
  renderIcon: () => React.ReactNode;
}> = [
  { key: "total", toneClass: "bg-primary-subtle text-primary", renderIcon: () => <Users className="size-4" aria-hidden="true" /> },
  { key: "open", status: "open", toneClass: "bg-info-subtle text-info", renderIcon: () => <FolderOpen className="size-4" aria-hidden="true" /> },
  { key: "completed", status: "completed", toneClass: "bg-success-subtle text-success", renderIcon: () => <CheckCircle2 className="size-4" aria-hidden="true" /> },
  { key: "archived", status: "archived", toneClass: "bg-muted text-muted-foreground", renderIcon: () => <Archive className="size-4" aria-hidden="true" /> },
];

export function DashboardKpiStrip({ totals, isEmployee }: { totals: DashboardTotals; isEmployee: boolean }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const baseTab = isEmployee ? "mine" : "all";

  return (
    <section aria-label={t("kpi.sectionLabel")} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {KPI_DEFS.map((def) => (
        <Link
          key={def.key}
          href={buildStudentsHref({ tab: baseTab, status: def.status })}
          className="group block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Card className="transition-colors duration-fast group-hover:border-primary-border">
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">{t(`kpi.${def.key}`)}</p>
                <p className="text-2xl font-semibold tabular-nums text-foreground">{format.number(totals[def.key])}</p>
              </div>
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-control", def.toneClass)}>
                {def.renderIcon()}
              </span>
            </CardContent>
          </Card>
        </Link>
      ))}
    </section>
  );
}
