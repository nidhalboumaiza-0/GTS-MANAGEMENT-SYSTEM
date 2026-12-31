"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import type { SuperAdminPersonRow } from "../types";
import { CreateDirectorDialog } from "./create-director-dialog";

type StatusFilter = "all" | "active" | "inactive";

function PeopleToolbar({ statusFilter, query, onStatus, onQuery }: { statusFilter: StatusFilter; query: string; onStatus: (s: StatusFilter) => void; onQuery: (q: string) => void }) {
  const t = useTranslations("superAdmin.people");
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "active", "inactive"] as const).map((key) => (
          <Button key={key} type="button" size="sm" variant={statusFilter === key ? "default" : "outline"} onClick={() => onStatus(key)}>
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

function PersonListItem({ p }: { p: SuperAdminPersonRow }) {
  const t = useTranslations("superAdmin");
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-6">
      <div className="min-w-0 space-y-0.5">
        <p className="truncate font-medium text-foreground">{p.fullName}</p>
        <Link href={`/super-admin/agencies/${p.agencyId}`} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary hover:underline">
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.agencyColor }} aria-hidden="true" />
          <span>{p.agencyName}</span>
        </Link>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">{t("people.assignedCount", { count: p.assignedStudentsCount })}</span>
        <Badge tone={p.isActive ? "success" : "neutral"}>{t(p.isActive ? "badges.active" : "badges.inactive")}</Badge>
      </div>
    </li>
  );
}

export function SuperAdminPeopleView({
  titleKey,
  subtitleKey,
  rows,
  showCreateDirector = false,
}: {
  titleKey: "directors" | "employees";
  subtitleKey: "directors" | "employees";
  rows: SuperAdminPersonRow[];
  showCreateDirector?: boolean;
}) {
  const t = useTranslations("superAdmin");
  const format = useFormatter();
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [query, setQuery] = React.useState("");

  const activeCount = React.useMemo(() => rows.filter((r) => r.isActive).length, [rows]);
  const q = query.trim().toLowerCase();
  const filtered = rows.filter((p) => {
    if (statusFilter === "active" && !p.isActive) return false;
    if (statusFilter === "inactive" && p.isActive) return false;
    return !q || p.fullName.toLowerCase().includes(q) || p.agencyName.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t(`${titleKey}.title`)}</h1>
          <p className="text-sm text-muted-foreground">
            {t(`${subtitleKey}.subtitle`)} • {t("people.summary", { total: format.number(rows.length), active: format.number(activeCount) })}
          </p>
        </div>
        {showCreateDirector ? <CreateDirectorDialog /> : null}
      </div>
      <PeopleToolbar statusFilter={statusFilter} query={query} onStatus={setStatusFilter} onQuery={setQuery} />
      <Card>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{t("common.empty")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {filtered.map((p) => <PersonListItem key={p.id} p={p} />)}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
