"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Download, Plus, RotateCcw, UserPlus, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  buildStudentsHref,
  buildStudentsQueryParams,
  hasAnyActiveFilter,
  type StudentsFilterState,
} from "../search-filters";
import type { StudentCountryOption, StudentListResult } from "../types";
import { ReassignStudentsDialog } from "./student-admin-dialogs";
import { StudentsFilterChips } from "./students-filter-chips";
import { StudentsFiltersBar } from "./students-filters-bar";
import { StudentsMonthlyGroups } from "./students-monthly-groups";
import { buildStudentsColumns } from "./students-table-columns";
import { useRememberStudentsListUrl } from "./use-students-return-url";

function StudentsHeaderBar({
  activeCountry,
  isAdmin,
  filters,
}: {
  activeCountry: StudentCountryOption | null;
  isAdmin: boolean;
  filters: StudentsFilterState;
}) {
  const t = useTranslations("students");
  const locale = useLocale();
  const exportParams = buildStudentsQueryParams(filters);
  exportParams.set("locale", locale);
  const exportHref = `/api/exports/students?${exportParams.toString()}`;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
          {activeCountry ? (
            <CountryLabel code={activeCountry.code} name={activeCountry.name} className="rounded-full border border-border bg-surface px-3 py-1 text-sm font-medium text-foreground" />
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isAdmin ? (
          <Button asChild variant="outline">
            <a href={exportHref} download>
              <Download className="size-4" aria-hidden="true" />
              <span>{t("actions.exportCsv")}</span>
            </a>
          </Button>
        ) : null}
        <Button asChild>
          <Link href="/students/new">
            <Plus className="size-4" aria-hidden="true" />
            <span>{t("actions.create")}</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}

function StudentsTabsBar({ filters, totalCount }: { filters: StudentsFilterState; totalCount: number }) {
  const t = useTranslations("students");
  const tabs: Array<{ key: "all" | "mine"; label: string }> = [
    { key: "all", label: t("list.tabs.all") },
    { key: "mine", label: t("list.tabs.mine") },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-1.5 rounded-card border border-border bg-muted p-1">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={buildStudentsHref({ ...filters, tab: item.key, page: 1 })}
            aria-current={filters.tab === item.key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-touch items-center rounded-control px-3 py-1.5 text-sm font-medium transition-colors duration-fast sm:min-h-control",
              filters.tab === item.key ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
      <span className="text-sm text-muted-foreground tabular-nums">{t("list.totalCount", { count: totalCount })}</span>
    </div>
  );
}

function StudentsPagination({ page, totalPages, filters }: { page: number; totalPages: number; filters: StudentsFilterState }) {
  const t = useTranslations("students");
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={t("list.paginationLabel")} className="flex items-center justify-between gap-3">
      <span className="text-xs text-muted-foreground tabular-nums">{t("list.pageIndicator", { page, totalPages })}</span>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={buildStudentsHref({ ...filters, page: page - 1 })}>
              <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
              <span>{t("list.previous")}</span>
            </Link>
          </Button>
        ) : null}
        {page < totalPages ? (
          <Button asChild variant="outline" size="sm">
            <Link href={buildStudentsHref({ ...filters, page: page + 1 })}>
              <span>{t("list.next")}</span>
              <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </div>
    </nav>
  );
}

function BulkReassignBar({ selectedCount, onClear, onReassign }: { selectedCount: number; onClear: () => void; onReassign: () => void }) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  if (selectedCount === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-primary-border bg-primary-subtle p-3 text-sm">
      <span className="font-medium text-foreground">{tCommon("selectedCount", { count: selectedCount })}</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>{tCommon("clear")}</Button>
        <Button type="button" size="sm" onClick={onReassign}>
          <UserPlus className="size-3.5" aria-hidden="true" />
          <span>{t("actions.reassignSelected")}</span>
        </Button>
      </div>
    </div>
  );
}

function StudentsEmptyPanel({ filters }: { filters: StudentsFilterState }) {
  const t = useTranslations("students");
  const hasFilters = hasAnyActiveFilter(filters);
  const descriptionKey = hasFilters
    ? "empty.filteredDescription"
    : filters.tab === "mine"
      ? "empty.mineDescription"
      : "empty.description";

  return (
    <EmptyState
      icon={<Users className="size-6" aria-hidden="true" />}
      title={t("empty.title")}
      description={t(descriptionKey)}
      action={
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hasFilters ? (
            <Button asChild variant="outline">
              <Link href={buildStudentsHref({ tab: filters.tab })}>
                <RotateCcw className="size-4" aria-hidden="true" />
                <span>{t("filters.clearAll")}</span>
              </Link>
            </Button>
          ) : null}
          <Button asChild>
            <Link href="/students/new">
              <Plus className="size-4" aria-hidden="true" />
              <span>{t("actions.create")}</span>
            </Link>
          </Button>
        </div>
      }
    />
  );
}

export function StudentsListView({ data }: { data: StudentListResult }) {
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [reassignOpen, setReassignOpen] = React.useState(false);
  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);
  useRememberStudentsListUrl();
  const t = useTranslations("students");
  const columns = buildStudentsColumns({
    isAdmin: data.isAdmin,
    selectedIds: selectedSet,
    onToggleRow: (id) => setSelectedIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])),
    t,
  });

  return (
    <div className="space-y-5">
      <StudentsHeaderBar activeCountry={data.activeCountry} isAdmin={data.isAdmin} filters={data.filters} />
      <StudentsTabsBar filters={data.filters} totalCount={data.totalCount} />
      <StudentsFiltersBar filters={data.filters} filterOptions={data.filterOptions} />
      <StudentsFilterChips filters={data.filters} filterOptions={data.filterOptions} />
      {data.isAdmin ? <BulkReassignBar selectedCount={selectedIds.length} onClear={() => setSelectedIds([])} onReassign={() => setReassignOpen(true)} /> : null}
      {data.items.length === 0 ? (
        <StudentsEmptyPanel filters={data.filters} />
      ) : (
        <StudentsMonthlyGroups items={data.items} monthCounts={data.monthCounts} columns={columns} />
      )}
      <StudentsPagination page={data.page} totalPages={data.totalPages} filters={data.filters} />
      {data.isAdmin ? <ReassignStudentsDialog open={reassignOpen} studentIds={selectedIds} staffMembers={data.staffMembers} onDone={() => setSelectedIds([])} onOpenChange={setReassignOpen} /> : null}
    </div>
  );
}
