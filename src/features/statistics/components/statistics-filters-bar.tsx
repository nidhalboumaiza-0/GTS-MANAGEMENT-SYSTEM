"use client";

import * as React from "react";
import { Download, GitCompare } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";
import { buildStatisticsHref } from "../period";
import {
  STATISTICS_PRESETS,
  type StatisticsFilterOptions,
  type StatisticsFilterState,
  type StatisticsPeriodRange,
  type StatisticsPreset,
} from "../types";

const ALL_VALUE = "__all__";

function PresetButtonsRow({
  filters,
  onSelectPreset,
}: {
  filters: StatisticsFilterState;
  onSelectPreset: (preset: StatisticsPreset) => void;
}) {
  const t = useTranslations("statistics");
  return (
    <div className="flex flex-wrap gap-1.5 rounded-control border border-border bg-muted p-1">
      {STATISTICS_PRESETS.map((preset) => (
        <Button
          key={preset}
          type="button"
          size="sm"
          variant={filters.preset === preset ? "secondary" : "ghost"}
          aria-pressed={filters.preset === preset}
          onClick={() => onSelectPreset(preset)}
        >
          {t(`presets.${preset}`)}
        </Button>
      ))}
    </div>
  );
}

function DimensionSelectsRow({
  filters,
  options,
  isAdmin,
  onUpdate,
}: {
  filters: StatisticsFilterState;
  options: StatisticsFilterOptions;
  isAdmin: boolean;
  onUpdate: (patch: Partial<StatisticsFilterState>) => void;
}) {
  const t = useTranslations("statistics.filters");
  return (
    <div className="flex flex-wrap items-end gap-3">
      <FormField id="stats-country" label={t("country")}>
        <Select value={filters.countryCode ?? ALL_VALUE} onValueChange={(v) => onUpdate({ countryCode: v === ALL_VALUE ? undefined : v })}>
          <SelectTrigger id="stats-country" className="min-w-40"><SelectValue placeholder={t("countryPlaceholder")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>{t("allCountries")}</SelectItem>
            {options.countries.map((c) => <SelectItem key={c.id} value={c.code}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
      <FormField id="stats-level" label={t("level")}>
        <Select value={filters.levelCode ?? ALL_VALUE} onValueChange={(v) => onUpdate({ levelCode: v === ALL_VALUE ? undefined : v })}>
          <SelectTrigger id="stats-level" className="min-w-36"><SelectValue placeholder={t("levelPlaceholder")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>{t("allLevels")}</SelectItem>
            {options.levels.map((l) => <SelectItem key={l.id} value={l.code}>{l.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
      {isAdmin ? (
        <FormField id="stats-employee" label={t("employee")}>
          <Select value={filters.assignedTo ?? ALL_VALUE} onValueChange={(v) => onUpdate({ assignedTo: v === ALL_VALUE ? undefined : v })}>
            <SelectTrigger id="stats-employee" className="min-w-44"><SelectValue placeholder={t("employeePlaceholder")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>{t("allEmployees")}</SelectItem>
              {options.staffMembers.map((s) => <SelectItem key={s.id} value={s.id}>{s.fullName}</SelectItem>)}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}
    </div>
  );
}

function CustomDatesRow({
  range,
  onUpdate,
}: {
  range: StatisticsPeriodRange;
  onUpdate: (patch: Partial<StatisticsFilterState>) => void;
}) {
  const t = useTranslations("statistics.filters");
  return (
    <div className="flex flex-wrap items-end gap-3">
      <FormField id="stats-start" label={t("from")}>
        <DatePicker id="stats-start" value={range.start} onValueChange={(v) => onUpdate({ preset: "custom", start: v, end: range.end })} placeholder={t("fromPlaceholder")} />
      </FormField>
      <FormField id="stats-end" label={t("to")}>
        <DatePicker id="stats-end" value={range.end} onValueChange={(v) => onUpdate({ preset: "custom", start: range.start, end: v })} placeholder={t("toPlaceholder")} />
      </FormField>
    </div>
  );
}

export function StatisticsFiltersBar({
  filters,
  range,
  options,
  isAdmin,
}: {
  filters: StatisticsFilterState;
  range: StatisticsPeriodRange;
  options: StatisticsFilterOptions;
  isAdmin: boolean;
}) {
  const t = useTranslations("statistics");
  const locale = useLocale();
  const router = useRouter();
  const pushPatch = (patch: Partial<StatisticsFilterState>) => router.push(buildStatisticsHref(patch, filters));
  const exportHref = `/api/exports/statistics${buildStatisticsHref(filters).replace(/^\/statistics/, "")}${buildStatisticsHref(filters).includes("?") ? "&" : "?"}locale=${locale}`;

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PresetButtonsRow
            filters={filters}
            onSelectPreset={(preset) => pushPatch(preset === "custom" ? { preset, start: range.start, end: range.end } : { preset, start: undefined, end: undefined })}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant={filters.compare ? "default" : "outline"} role="switch" aria-checked={filters.compare} onClick={() => pushPatch({ compare: !filters.compare })}>
              <GitCompare className="size-4" aria-hidden="true" />
              <span>{t("actions.comparePrevious")}</span>
            </Button>
            {isAdmin ? (
              <Button asChild variant="outline" size="sm">
                <a href={exportHref} download>
                  <Download className="size-4" aria-hidden="true" />
                  <span>{t("actions.exportCsv")}</span>
                </a>
              </Button>
            ) : null}
          </div>
        </div>
        {filters.preset === "custom" ? <CustomDatesRow range={range} onUpdate={pushPatch} /> : null}
        <DimensionSelectsRow filters={filters} options={options} isAdmin={isAdmin} onUpdate={pushPatch} />
      </CardContent>
    </Card>
  );
}
