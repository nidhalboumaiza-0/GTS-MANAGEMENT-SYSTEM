"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Link } from "@/i18n/navigation";
import type { SuperAdminAgencySummary } from "../types";
import { CreateDirectorDialog } from "./create-director-dialog";

type FilterState = "all" | "configured" | "pending";

function AgencyStatTile({ label, value }: { label: string; value: number }) {
  const format = useFormatter();
  return (
    <div className="rounded-control bg-surface-subtle/70 px-2.5 py-2 text-center">
      <p className="text-sm font-semibold tabular-nums text-foreground">{format.number(value)}</p>
      <p className="truncate text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function AgenciesToolbar({ filter, query, onFilter, onQuery }: { filter: FilterState; query: string; onFilter: (f: FilterState) => void; onQuery: (q: string) => void }) {
  const t = useTranslations("superAdmin.agencies");
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "configured", "pending"] as const).map((key) => (
          <Button key={key} type="button" size="sm" variant={filter === key ? "default" : "outline"} onClick={() => onFilter(key)}>
            {t(`filters.${key}`)}
          </Button>
        ))}
      </div>
      <div className="relative w-full sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} className="ps-9" />
      </div>
    </div>
  );
}

function AgencyCard({ a }: { a: SuperAdminAgencySummary }) {
  const t = useTranslations("superAdmin");
  const format = useFormatter();
  return (
    <Link href={`/super-admin/agencies/${a.id}`} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full transition-colors duration-fast hover:border-primary-border">
        <CardContent className="space-y-4 p-5">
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
          <div className="grid grid-cols-4 gap-2">
            <AgencyStatTile label={t("nav.students")} value={a.studentsCount} />
            <AgencyStatTile label={t("kpis.applications")} value={a.applicationsCount} />
            <AgencyStatTile label={t("leaderboard.visa")} value={a.visaFilesCount} />
            <AgencyStatTile label={t("nav.employees")} value={a.employeesCount} />
          </div>
          <ProgressBar value={a.completionRate} max={100} label={t("agencies.completionRate")} tone={a.completionRate >= 70 ? "success" : "primary"} />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground">
            <span>{t("agencies.createdOn", { date: format.dateTime(new Date(a.createdAt), { dateStyle: "medium" }) })}</span>
            <span className="uppercase">{a.defaultLocale}</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export function SuperAdminAgenciesView({ agencies }: { agencies: SuperAdminAgencySummary[] }) {
  const t = useTranslations("superAdmin");
  const [filter, setFilter] = React.useState<FilterState>("all");
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return agencies.filter((a) => {
      if (filter === "configured" && !a.onboardingCompleted) return false;
      if (filter === "pending" && a.onboardingCompleted) return false;
      if (!q) return true;
      return a.name.toLowerCase().includes(q) || a.saasName.toLowerCase().includes(q) || a.slug.toLowerCase().includes(q);
    });
  }, [agencies, filter, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("agencies.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("agencies.subtitle")}</p>
        </div>
        <CreateDirectorDialog />
      </div>
      <AgenciesToolbar filter={filter} query={query} onFilter={setFilter} onQuery={setQuery} />
      {filtered.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{t("common.empty")}</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((a) => <AgencyCard key={a.id} a={a} />)}
        </div>
      )}
    </div>
  );
}
