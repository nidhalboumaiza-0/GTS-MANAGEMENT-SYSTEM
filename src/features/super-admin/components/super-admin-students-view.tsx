"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryFlag } from "@/components/ui/country-flag";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import type { SuperAdminStudentRow } from "../types";

type StudentFilter = "all" | "open" | "completed" | "archived";

function StudentsToolbar({ statusFilter, query, onStatus, onQuery }: { statusFilter: StudentFilter; query: string; onStatus: (s: StudentFilter) => void; onQuery: (q: string) => void }) {
  const t = useTranslations("superAdmin");
  const statusLabel = (s: string) => t.has(`statuses.student.${s}`) ? t(`statuses.student.${s}`) : s;
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "open", "completed", "archived"] as const).map((key) => (
          <Button key={key} type="button" size="sm" variant={statusFilter === key ? "default" : "outline"} onClick={() => onStatus(key)}>
            {key === "all" ? t("people.filters.all") : statusLabel(key)}
          </Button>
        ))}
      </div>
      <div className="relative w-full sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={t("students.searchPlaceholder")} aria-label={t("students.searchPlaceholder")} className="ps-9" />
      </div>
    </div>
  );
}

function StudentListItem({ s }: { s: SuperAdminStudentRow }) {
  const t = useTranslations("superAdmin");
  const format = useFormatter();
  const statusLabel = t.has(`statuses.student.${s.status}`) ? t(`statuses.student.${s.status}`) : s.status;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-6">
      <div className="min-w-0 space-y-0.5">
        <p className="truncate font-medium text-foreground">{`${s.firstName} ${s.lastName}`}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Link href={`/super-admin/agencies/${s.agencyId}`} className="inline-flex items-center gap-1 hover:text-primary hover:underline">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.agencyColor }} aria-hidden="true" />
            <span>{s.agencyName}</span>
          </Link>
          {s.countryCode && s.countryName ? (
            <span className="inline-flex items-center gap-1">• <CountryFlag code={s.countryCode} size="sm" /><span>{s.countryName}</span></span>
          ) : null}
          {s.levelName ? <span>• {s.levelName}</span> : null}
          {s.assignedToName ? <span>• {s.assignedToName}</span> : null}
          <span>• {format.dateTime(new Date(`${s.registeredOn}T12:00:00Z`), { dateStyle: "medium" })}</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">{t("students.appsCount", { count: s.applicationsCount })}</span>
        <Badge tone={s.status === "completed" ? "success" : "neutral"}>{statusLabel}</Badge>
      </div>
    </li>
  );
}

export function SuperAdminStudentsView({ rows }: { rows: SuperAdminStudentRow[] }) {
  const t = useTranslations("superAdmin");
  const format = useFormatter();
  const [statusFilter, setStatusFilter] = React.useState<StudentFilter>("all");
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!q) return true;
      const full = `${s.firstName} ${s.lastName}`.toLowerCase();
      return full.includes(q) || s.agencyName.toLowerCase().includes(q) || (s.countryName ?? "").toLowerCase().includes(q);
    });
  }, [rows, statusFilter, query]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("students.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("students.subtitle")} • {t("students.countSummary", { count: format.number(filtered.length) })}
        </p>
      </div>
      <StudentsToolbar statusFilter={statusFilter} query={query} onStatus={setStatusFilter} onQuery={setQuery} />
      <Card>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{t("common.empty")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {filtered.map((s) => <StudentListItem key={s.id} s={s} />)}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
