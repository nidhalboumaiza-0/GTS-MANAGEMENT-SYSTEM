"use client";

import { Award, Banknote, Briefcase, FileText, LayoutGrid, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { buildStatisticsHref } from "../period";
import type { StatisticsPageBundle, StatisticsTab } from "../types";
import { StatisticsFiltersBar } from "./statistics-filters-bar";
import { StatisticsApplicationsTab } from "./tab-applications";
import { StatisticsDocumentsTab } from "./tab-documents";
import { StatisticsFinanceTab } from "./tab-finance";
import { StatisticsOverviewTab } from "./tab-overview";
import { StatisticsTeamTab } from "./tab-team";
import { StatisticsVisaScholarshipsTab } from "./tab-visa-scholarships";

const TAB_DEFS: Array<{ key: StatisticsTab; adminOnly?: boolean; icon: React.ComponentType<{ className?: string }> }> = [
  { key: "overview", icon: LayoutGrid },
  { key: "applications", icon: Briefcase },
  { key: "documents", icon: FileText },
  { key: "finance", icon: Banknote },
  { key: "team", adminOnly: true, icon: Users },
  { key: "visa_scholarships", icon: Award },
];

function StatisticsTabsNav({ bundle }: { bundle: StatisticsPageBundle }) {
  const t = useTranslations("statistics.tabs");
  const visible = TAB_DEFS.filter((item) => !item.adminOnly || bundle.isAdmin);
  return (
    <nav aria-label={t("navLabel")} className="flex flex-wrap gap-1.5 rounded-card border border-border bg-muted p-1">
      {visible.map((item) => {
        const Icon = item.icon;
        const active = bundle.filters.tab === item.key;
        return (
          <Link
            key={item.key}
            href={buildStatisticsHref({ tab: item.key }, bundle.filters)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-touch items-center gap-2 rounded-control px-3 py-1.5 text-sm font-medium transition-colors duration-fast sm:min-h-control",
              active ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span>{t(item.key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function renderActiveTab(bundle: StatisticsPageBundle): React.ReactNode {
  const map: Record<StatisticsTab, () => React.ReactNode> = {
    overview: () => bundle.overview ? <StatisticsOverviewTab data={bundle.overview} filters={bundle.filters} isAdmin={bundle.isAdmin} /> : null,
    applications: () => bundle.applications ? <StatisticsApplicationsTab data={bundle.applications} filters={bundle.filters} /> : null,
    documents: () => bundle.documents ? <StatisticsDocumentsTab data={bundle.documents} isAdmin={bundle.isAdmin} /> : null,
    finance: () => bundle.finance ? <StatisticsFinanceTab data={bundle.finance} /> : null,
    team: () => bundle.team && bundle.isAdmin ? <StatisticsTeamTab data={bundle.team} /> : null,
    visa_scholarships: () => bundle.visaScholarships ? <StatisticsVisaScholarshipsTab data={bundle.visaScholarships} isAdmin={bundle.isAdmin} /> : null,
  };
  return map[bundle.filters.tab]();
}

export function StatisticsView({ bundle }: { bundle: StatisticsPageBundle }) {
  const t = useTranslations("statistics");
  const title = bundle.isAdmin ? t("title") : t("myTitle");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        <span className="text-xs font-medium text-muted-foreground tabular-nums" dir="ltr">
          {bundle.range.start} → {bundle.range.end}
        </span>
      </div>
      <StatisticsTabsNav bundle={bundle} />
      <StatisticsFiltersBar filters={bundle.filters} range={bundle.range} options={bundle.filterOptions} isAdmin={bundle.isAdmin} />
      {renderActiveTab(bundle)}
    </div>
  );
}
