"use client";

import { AlertTriangle, Banknote, FileX2, FileWarning, Plane } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getStaggerClass } from "@/components/charts";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { DashboardNeedsAttention } from "../types";

function buildAttentionTiles(
  needsAttention: DashboardNeedsAttention,
  warningMonths: number,
  tab: "all" | "mine",
  t: (key: string, values?: Record<string, string | number>) => string,
) {
  return [
    { key: "missing", count: needsAttention.missing_only_count ?? needsAttention.missing_docs_count, label: t("missingDocs"), href: buildStudentsHref({ tab, missingDocs: true }), tone: "text-warning", icon: <FileWarning className="size-4" aria-hidden="true" /> },
    { key: "rejected", count: needsAttention.rejected_docs_count ?? 0, label: t("rejectedDocs"), href: buildStudentsHref({ tab, missingDocs: true }), tone: "text-danger", icon: <FileX2 className="size-4" aria-hidden="true" /> },
    { key: "passport", count: needsAttention.expiring_passports_count, label: t("expiringPassports", { months: warningMonths }), href: buildStudentsHref({ tab, passportExpiring: true }), tone: "text-danger", icon: <AlertTriangle className="size-4" aria-hidden="true" /> },
    { key: "visa", count: needsAttention.unready_visas_count, label: t("unreadyVisas"), href: buildStudentsHref({ tab, hasVisa: "yes", visaStatus: "open" }), tone: "text-info", icon: <Plane className="size-4" aria-hidden="true" /> },
    { key: "fees", count: needsAttention.overdue_fees_count, label: t("overdueFees"), href: buildStudentsHref({ tab, owedOnly: true, owedDays: 30 }), tone: "text-warning", icon: <Banknote className="size-4" aria-hidden="true" /> },
  ];
}

export function DashboardAttentionCard({
  needsAttention,
  warningMonths,
  isEmployee,
}: {
  needsAttention: DashboardNeedsAttention;
  warningMonths: number;
  isEmployee: boolean;
}) {
  const t = useTranslations("dashboard.attention");
  const format = useFormatter();
  const items = buildAttentionTiles(needsAttention, warningMonths, isEmployee ? "mine" : "all", t);

  return (
    <Card className={getStaggerClass(2)}>
      <CardHeader className="pb-3"><CardTitle className="text-base">{t("sectionLabel")}</CardTitle></CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {items.map((item) => (
            <Link key={item.key} href={item.href} className="flex flex-col justify-between gap-2 rounded-control border border-border bg-surface-muted/40 p-3 transition-colors duration-fast hover:border-primary-border hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex items-center justify-between gap-2">
                <span className={cn("shrink-0", item.tone)}>{item.icon}</span>
                <span className="text-xl font-semibold tabular-nums text-foreground">{format.number(item.count)}</span>
              </div>
              <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
