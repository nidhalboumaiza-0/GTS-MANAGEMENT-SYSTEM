"use client";

import * as React from "react";
import { ArrowLeft, GitCompare, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { Link, useRouter } from "@/i18n/navigation";
import { serializeTrainingFilters } from "../helpers";
import type { TrainingListFilters, TrainingListResult } from "../types";
import { TrainingCentreCard } from "./training-badges";
import { TrainingFiltersBar } from "./training-filters-bar";

function PaginationControls({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  const t = useTranslations("trainingCentres.list");
  if (totalPages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
      <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>{t("prevPage")}</Button>
      <span className="px-2 text-xs tabular-nums text-muted-foreground">{t("pageOf", { page, total: totalPages })}</span>
      <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>{t("nextPage")}</Button>
    </div>
  );
}

function CompareBar({ ids, onClear }: { ids: string[]; onClear: () => void }) {
  const t = useTranslations("trainingCentres");
  if (ids.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-primary-border bg-primary-subtle px-4 py-2.5 text-sm">
      <span className="font-medium text-foreground">{t("compare.selectedBar", { count: ids.length })}</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>{t("actions.clear")}</Button>
        <Button asChild size="sm">
          <Link href={`/training-centres/compare?ids=${ids.join(",")}`}><GitCompare className="size-4" aria-hidden="true" /><span>{t("actions.compareNow")}</span></Link>
        </Button>
      </div>
    </div>
  );
}

export function TrainingCountryView({ result, filters }: { result: TrainingListResult; filters: TrainingListFilters }) {
  const t = useTranslations("trainingCentres");
  const router = useRouter();
  const [compareIds, setCompareIds] = React.useState<string[]>([]);
  const basePath = `/training-centres/country/${result.country?.code ?? filters.countryCode ?? ""}`;
  const updateFilters = (patch: Partial<TrainingListFilters>) => router.push(`${basePath}${serializeTrainingFilters({ ...filters, ...patch })}`);
  const toggleCompare = (id: string) => setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev));

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link href="/training-centres" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToHome")}</span>
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            {result.country ? <h1 className="text-2xl font-semibold tracking-tight text-foreground"><CountryLabel code={result.country.code} name={result.country.name} size="lg" /></h1> : null}
            <p role="status" aria-atomic="true" className="text-sm text-muted-foreground">{t("list.resultsSummary", { count: result.totalCount })}</p>
          </div>
          <Button asChild size="sm"><Link href="/training-centres/new"><Plus className="size-4" aria-hidden="true" /><span>{t("actions.newCentre")}</span></Link></Button>
        </div>
      </div>
      <TrainingFiltersBar filters={filters} fields={result.fields} cityRegionOptions={result.cityRegionOptions} isAdmin={result.isAdmin} onUpdate={updateFilters} onReset={() => router.push(basePath)} />
      <CompareBar ids={compareIds} onClear={() => setCompareIds([])} />
      {result.items.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{t("list.empty")}</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {result.items.map((item) => <TrainingCentreCard key={item.id} item={item} compareSelected={compareIds.includes(item.id)} onToggleCompare={toggleCompare} />)}
        </div>
      )}
      <PaginationControls page={result.page} totalPages={result.totalPages} onPage={(p) => updateFilters({ page: p })} />
    </div>
  );
}
