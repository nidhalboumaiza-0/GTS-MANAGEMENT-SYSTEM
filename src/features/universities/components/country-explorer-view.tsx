"use client";

import * as React from "react";
import { ArrowLeft, Building2, ChevronLeft, ChevronRight, GitCompare, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CountryLabel } from "@/components/ui/country-flag";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Link, useRouter } from "@/i18n/navigation";
import type { CountryExplorerResult, UniversityListFilters, UniversityListItem } from "../types";
import { CountryFiltersBar } from "./country-filters-bar";
import { FavouriteButton, UniversityCardItem, UniversityKindBadge } from "./university-badges";

function buildCountryQueryString(next: UniversityListFilters): string {
  const params = new URLSearchParams();
  const pairs: Array<[string, string | undefined]> = [
    ["level", next.levelCode],
    ["field", next.fieldCode],
    ["city", next.cityOrRegion],
    ["doctorate", next.doctorate && next.doctorate !== "all" ? next.doctorate : undefined],
    ["lang", next.teachingLang],
    ["used", next.usedOnly ? "1" : undefined],
    ["q", next.q],
    ["sort", next.sort && next.sort !== "name_asc" ? next.sort : undefined],
    ["view", next.view === "table" ? "table" : undefined],
    ["page", next.page && next.page > 1 ? String(next.page) : undefined],
  ];
  for (const [k, v] of pairs) if (v) params.set(k, v);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function CompareStickyBar({
  selectedIds,
  onClear,
}: {
  selectedIds: string[];
  onClear: () => void;
}) {
  const t = useTranslations("universities");
  if (selectedIds.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-primary-border bg-primary-subtle p-3">
      <span className="text-sm font-medium text-foreground">
        {t("compare.selectedHint", { count: selectedIds.length })}
      </span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          {t("filters.reset")}
        </Button>
        <Button asChild size="sm" disabled={selectedIds.length < 2}>
          <Link href={`/universities/compare?ids=${selectedIds.join(",")}`}>
            <GitCompare className="size-4" aria-hidden="true" />
            <span>{t("actions.compareNow")}</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}

function ExplorerPagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  const t = useTranslations("students.list");
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={t("paginationLabel")} className="flex items-center justify-between border-t border-border pt-4">
      <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        <span>{t("previous")}</span>
      </Button>
      <span className="text-sm tabular-nums text-muted-foreground">
        {t("pageIndicator", { page, totalPages })}
      </span>
      <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        <span>{t("next")}</span>
        <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
      </Button>
    </nav>
  );
}

function useTableColumns(
  compareIds: string[],
  onToggleCompare: (id: string) => void,
): DataTableColumn<UniversityListItem>[] {
  const t = useTranslations("universities");
  return [
    {
      key: "name",
      header: t("columns.university"),
      cell: (u) => (
        <div className="space-y-1">
          <Link href={`/universities/${u.id}`} className="font-semibold text-foreground hover:text-primary hover:underline">
            {u.name}
          </Link>
          <div className="flex flex-wrap gap-1.5">
            <UniversityKindBadge kind={u.kind} />
            {u.offersDoctorate ? <Badge tone="success">{t("badges.doctorate")}</Badge> : null}
          </div>
        </div>
      ),
    },
    {
      key: "city",
      header: t("columns.city"),
      cell: (u) => <span>{[u.city, u.region].filter(Boolean).join(", ") || "—"}</span>,
    },
    {
      key: "languages",
      header: t("columns.languages"),
      cell: (u) => (
        <div className="flex flex-wrap gap-1">
          {u.teachingLanguages.map((l) => <Badge key={l} tone="info">{t(`languages.${l}`)}</Badge>)}
        </div>
      ),
    },
    {
      key: "actions",
      header: t("columns.actions"),
      cell: (u) => (
        <div className="flex items-center gap-2">
          <FavouriteButton universityId={u.id} initialFavourite={u.isFavourite} universityName={u.name} size="icon" />
          <Button type="button" variant={compareIds.includes(u.id) ? "default" : "outline"} size="sm" onClick={() => onToggleCompare(u.id)}>
            {t("actions.compare")}
          </Button>
        </div>
      ),
    },
  ];
}

function CountryExplorerHeader({ data }: { data: CountryExplorerResult }) {
  const t = useTranslations("universities");
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/universities">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t("actions.backToExplorer")}</span>
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            <CountryLabel code={data.country.code} name={data.country.name} size="md" />
          </h1>
          <Badge tone="neutral">{t("country.totalCount", { count: data.totalCount })}</Badge>
        </div>
      </div>
      <Button asChild size="sm">
        <Link href={`/universities/new?country=${data.country.code}`}>
          <Plus className="size-4" aria-hidden="true" />
          <span>{t("actions.add")}</span>
        </Link>
      </Button>
    </div>
  );
}

function CountryResultsBody({
  data,
  filters,
  columns,
  compareIds,
  onToggleCompare,
}: {
  data: CountryExplorerResult;
  filters: UniversityListFilters;
  columns: DataTableColumn<UniversityListItem>[];
  compareIds: string[];
  onToggleCompare: (id: string) => void;
}) {
  const t = useTranslations("universities");
  if (data.items.length === 0) {
    return (
      <EmptyState
        icon={<Building2 className="size-5" aria-hidden="true" />}
        title={t("empty.title")}
        description={filters.usedOnly ? t("empty.usedPlaceholder") : t("empty.description")}
      />
    );
  }
  if (filters.view === "table") {
    return <DataTable rows={data.items} columns={columns} getRowKey={(u) => u.id} emptyTitle={t("empty.title")} />;
  }
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {data.items.map((item) => (
        <UniversityCardItem key={item.id} item={item} compareSelected={compareIds.includes(item.id)} onToggleCompare={onToggleCompare} />
      ))}
    </div>
  );
}

export function CountryExplorerView({
  data,
  filters,
}: {
  data: CountryExplorerResult;
  filters: UniversityListFilters;
}) {
  const router = useRouter();
  const [compareIds, setCompareIds] = React.useState<string[]>([]);
  const basePath = `/universities/country/${data.country.code}`;
  const columns = useTableColumns(compareIds, toggleCompare);

  function applyFilters(patch: Partial<UniversityListFilters>) {
    router.push(`${basePath}${buildCountryQueryString({ ...filters, ...patch, page: patch.page ?? 1 })}`);
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : [...prev.slice(1), id],
    );
  }

  return (
    <div className="space-y-5">
      <CountryExplorerHeader data={data} />
      <CountryFiltersBar filters={filters} levels={data.levels} fields={data.fields} cityRegionOptions={data.cityRegionOptions} onPatchFilters={applyFilters} onResetFilters={() => router.push(basePath)} />
      <CompareStickyBar selectedIds={compareIds} onClear={() => setCompareIds([])} />
      <CountryResultsBody data={data} filters={filters} columns={columns} compareIds={compareIds} onToggleCompare={toggleCompare} />
      <ExplorerPagination page={data.page} totalPages={data.totalPages} onPageChange={(nextPage) => applyFilters({ page: nextPage })} />
    </div>
  );
}
