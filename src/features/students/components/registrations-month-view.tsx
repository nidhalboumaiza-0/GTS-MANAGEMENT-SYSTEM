"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link, useRouter } from "@/i18n/navigation";
import type { StudentListResult } from "../types";
import { buildStudentsColumns } from "./students-table-columns";
import { useRememberStudentsListUrl } from "./use-students-return-url";

const MONTHS = Array.from({ length: 12 }, (_, idx) => idx + 1);

function buildRegHref(year: number, month: number, page?: number): string {
  const params = new URLSearchParams({ year: String(year), month: String(month) });
  if (page && page > 1) params.set("page", String(page));
  return `/students/registrations?${params.toString()}`;
}

function shiftMonth(year: number, month: number, delta: -1 | 1): { year: number; month: number } {
  const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
}

function MonthYearSelects({ year, month, years }: { year: number; month: number; years: number[] }) {
  const t = useTranslations("students");
  const format = useFormatter();
  const router = useRouter();
  const allYears = Array.from(new Set([...years, year])).sort((a, b) => b - a);

  return (
    <>
      <FormField id="reg-month" label={t("filters.month")}>
        <Select value={String(month)} onValueChange={(v) => router.push(buildRegHref(year, Number.parseInt(v, 10)))}>
          <SelectTrigger id="reg-month" className="min-w-36"><SelectValue placeholder={t("filters.month")} /></SelectTrigger>
          <SelectContent>
            {MONTHS.map((m) => (
              <SelectItem key={m} value={String(m)}>
                {format.dateTime(new Date(Date.UTC(2026, m - 1, 1)), { month: "long", timeZone: "UTC" })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField id="reg-year" label={t("filters.year")}>
        <Select value={String(year)} onValueChange={(v) => router.push(buildRegHref(Number.parseInt(v, 10), month))}>
          <SelectTrigger id="reg-year" className="min-w-28"><SelectValue placeholder={t("filters.year")} /></SelectTrigger>
          <SelectContent>
            {allYears.map((y) => <SelectItem key={y} value={String(y)}>{String(y)}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
    </>
  );
}

function RegistrationsPickerBar({ year, month, years, totalCount }: { year: number; month: number; years: number[]; totalCount: number }) {
  const t = useTranslations("students");
  const format = useFormatter();
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const heading = format.dateTime(new Date(Date.UTC(year, month - 1, 1)), { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end justify-between gap-4 p-4">
        <div className="flex flex-wrap items-end gap-2">
          <Button asChild variant="outline" size="icon" aria-label={t("registrations.prevMonth")} className="shrink-0">
            <Link href={buildRegHref(prev.year, prev.month)}><ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" /></Link>
          </Button>
          <MonthYearSelects year={year} month={month} years={years} />
          <Button asChild variant="outline" size="icon" aria-label={t("registrations.nextMonth")} className="shrink-0">
            <Link href={buildRegHref(next.year, next.month)}><ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" /></Link>
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 pb-1">
          <Badge tone="neutral" className="capitalize tabular-nums">
            <CalendarDays className="size-3.5" aria-hidden="true" /><span>{heading}</span>
          </Badge>
          <Badge tone="info" className="tabular-nums">{t("groups.monthCount", { count: totalCount })}</Badge>
        </div>
      </CardContent>
    </Card>
  );
}

export function RegistrationsMonthView({ data, year, month }: { data: StudentListResult; year: number; month: number }) {
  const t = useTranslations("students");
  const router = useRouter();
  const saveScroll = useRememberStudentsListUrl();
  const emptySet = React.useMemo(() => new Set<string>(), []);
  const columns = buildStudentsColumns({ isAdmin: false, selectedIds: emptySet, onToggleRow: () => {}, t });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("registrations.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("registrations.subtitle")}</p>
        </div>
        <Button asChild><Link href="/students/new"><Plus className="size-4" aria-hidden="true" /><span>{t("actions.create")}</span></Link></Button>
      </div>
      <RegistrationsPickerBar year={year} month={month} years={data.filterOptions.years} totalCount={data.totalCount} />
      {data.items.length === 0 ? (
        <EmptyState
          icon={<Users className="size-6" aria-hidden="true" />}
          title={t("registrations.emptyTitle")}
          description={t("registrations.emptyDescription")}
          action={<Button asChild variant="outline"><Link href="/students">{t("actions.backToList")}</Link></Button>}
        />
      ) : (
        <DataTable columns={columns} rows={data.items} getRowKey={(r) => r.id} onRowClick={(r) => { saveScroll(); router.push(`/students/${r.id}`); }} caption={t("registrations.title")} />
      )}
      <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalCount} pageSize={data.pageSize} getHref={(page) => buildRegHref(year, month, page)} />
    </div>
  );
}
