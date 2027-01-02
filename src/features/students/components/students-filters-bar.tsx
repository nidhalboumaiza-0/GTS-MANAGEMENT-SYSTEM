"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, Search, SlidersHorizontal, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { useRouter } from "@/i18n/navigation";
import { buildStudentsHref, hasAdvancedFilters, type StudentsFilterState } from "../search-filters";
import type { StudentFileStatus, StudentsFilterOptions, StudentStudyPath } from "../types";
import { AdvancedFilterFields, FilterSelectField } from "./students-advanced-filters";

const FILE_STATUSES: StudentFileStatus[] = ["open", "completed", "archived"];
const STUDY_PATHS: StudentStudyPath[] = ["university", "training_center", "both"];
const MONTHS = Array.from({ length: 12 }, (_, idx) => idx + 1);

function SearchQueryForm({ initialQuery, onApply }: { initialQuery: string; onApply: (q?: string) => void }) {
  const t = useTranslations("students");
  const [value, setValue] = React.useState(initialQuery);
  const inputId = React.useId();

  return (
    <form onSubmit={(e) => { e.preventDefault(); onApply(value.trim() || undefined); }} className="flex flex-1 flex-wrap items-center gap-2">
      <div className="relative min-w-56 flex-1">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          id={inputId} type="search" aria-label={t("filters.searchLabel")} placeholder={t("filters.searchPlaceholder")}
          value={value} onChange={(e) => setValue(e.target.value)}
          className="h-control w-full rounded-control border border-input bg-surface ps-9 pe-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {value ? (
          <button
            type="button" aria-label={t("filters.clearAll")}
            onClick={() => { setValue(""); if (initialQuery) onApply(undefined); }}
            className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <Button type="submit" variant="outline" size="sm">{t("filters.applySearch")}</Button>
    </form>
  );
}

function PrimaryFilterSelects({
  filters,
  options,
  onPatch,
}: {
  filters: StudentsFilterState;
  options: StudentsFilterOptions;
  onPatch: (patch: Partial<StudentsFilterState>) => void;
}) {
  const t = useTranslations("students");
  const format = useFormatter();

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <FilterSelectField
        id="filter-study-path" label={t("filters.studyPath")} value={filters.studyPath} allLabel={t("filters.allStudyPaths")}
        items={STUDY_PATHS.map((sp) => ({ value: sp, label: t(`studyPath.${sp}`) }))}
        onChange={(v) => onPatch({ studyPath: v as StudentStudyPath | undefined })}
      />
      <FilterSelectField
        id="filter-country" label={t("filters.country")} value={filters.countryCode} allLabel={t("filters.allCountries")}
        items={options.countries.map((c) => ({ value: c.code, label: <CountryLabel code={c.code} name={c.name} size="sm" /> }))}
        onChange={(v) => onPatch({ countryCode: v })}
      />
      <FilterSelectField
        id="filter-year" label={t("filters.year")} value={filters.year ? String(filters.year) : undefined} allLabel={t("filters.allYears")}
        items={options.years.map((y) => ({ value: String(y), label: String(y) }))}
        onChange={(v) => onPatch({ year: v ? Number.parseInt(v, 10) : undefined })}
      />
      <FilterSelectField
        id="filter-month" label={t("filters.month")} value={filters.month ? String(filters.month) : undefined} allLabel={t("filters.allMonths")}
        items={MONTHS.map((m) => ({ value: String(m), label: format.dateTime(new Date(Date.UTC(2026, m - 1, 1)), { month: "long", timeZone: "UTC" }) }))}
        onChange={(v) => onPatch({ month: v ? Number.parseInt(v, 10) : undefined })}
      />
      <FilterSelectField
        id="filter-level" label={t("filters.level")} value={filters.levelCode} allLabel={t("filters.allLevels")}
        items={options.levels.map((l) => ({ value: l.code, label: l.name }))}
        onChange={(v) => onPatch({ levelCode: v })}
      />
      <FilterSelectField
        id="filter-status" label={t("filters.fileStatus")} value={filters.status} allLabel={t("filters.allFileStatuses")}
        items={FILE_STATUSES.map((st) => ({ value: st, label: t(`filters.fileStatusValues.${st}`) }))}
        onChange={(v) => onPatch({ status: v as StudentFileStatus | undefined })}
      />
    </div>
  );
}

export function StudentsFiltersBar({ filters, filterOptions }: { filters: StudentsFilterState; filterOptions: StudentsFilterOptions }) {
  const t = useTranslations("students");
  const router = useRouter();
  const [showMore, setShowMore] = React.useState(() => hasAdvancedFilters(filters));
  const applyPatch = (patch: Partial<StudentsFilterState>) => router.push(buildStudentsHref({ ...filters, ...patch, page: 1 }));

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchQueryForm key={filters.q ?? ""} initialQuery={filters.q ?? ""} onApply={(q) => applyPatch({ q })} />
          <Button type="button" variant="outline" size="sm" aria-expanded={showMore} onClick={() => setShowMore((p) => !p)}>
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            <span>{t(showMore ? "filters.lessFilters" : "filters.moreFilters")}</span>
            {showMore ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
          </Button>
        </div>
        <PrimaryFilterSelects filters={filters} options={filterOptions} onPatch={applyPatch} />
        {showMore ? <AdvancedFilterFields filters={filters} options={filterOptions} onPatch={applyPatch} /> : null}
      </CardContent>
    </Card>
  );
}
