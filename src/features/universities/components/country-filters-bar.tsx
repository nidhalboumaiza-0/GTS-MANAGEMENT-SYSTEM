"use client";

import * as React from "react";
import { LayoutGrid, RotateCcw, Search, Table as TableIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TEACHING_LANGUAGES } from "../importer";
import type {
  DoctorateFilter,
  UniversityFieldOption,
  UniversityLevelOption,
  UniversityListFilters,
  UniversitySortKey,
  UniversityViewMode,
} from "../types";

interface CountryFiltersBarProps {
  filters: UniversityListFilters;
  levels: UniversityLevelOption[];
  fields: UniversityFieldOption[];
  cityRegionOptions: string[];
  onPatchFilters: (patch: Partial<UniversityListFilters>) => void;
  onResetFilters: () => void;
}

function PrimaryFiltersRow({
  filters, searchValue, onSearchChange, onSearchSubmit, levels, fields, cityRegionOptions, onPatch,
}: {
  filters: UniversityListFilters; searchValue: string; onSearchChange: (val: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void; levels: UniversityLevelOption[];
  fields: UniversityFieldOption[]; cityRegionOptions: string[]; onPatch: (patch: Partial<UniversityListFilters>) => void;
}) {
  const t = useTranslations("universities.filters");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <form onSubmit={onSearchSubmit} className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input type="search" aria-label={t("searchLabel")} placeholder={t("searchPlaceholder")} value={searchValue} onChange={(e) => onSearchChange(e.target.value)} className="ps-9" />
      </form>
      <Select value={filters.levelCode || "all"} onValueChange={(v) => onPatch({ levelCode: v === "all" ? "" : v })}>
        <SelectTrigger aria-label={t("levelLabel")}><SelectValue placeholder={t("allLevels")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("allLevels")}</SelectItem>
          {levels.map((lv) => <SelectItem key={lv.id} value={lv.code}>{lv.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Combobox aria-label={t("fieldLabel")} placeholder={t("allFields")} value={filters.fieldCode || ""} onValueChange={(v) => onPatch({ fieldCode: v })} options={[{ value: "", label: t("allFields") }, ...fields.map((f) => ({ value: f.code, label: f.name }))]} />
      <Combobox aria-label={t("cityLabel")} placeholder={t("allCities")} value={filters.cityOrRegion || ""} onValueChange={(v) => onPatch({ cityOrRegion: v })} options={[{ value: "", label: t("allCities") }, ...cityRegionOptions.map((c) => ({ value: c, label: c }))]} />
    </div>
  );
}

function SecondarySelectControls({ filters, onPatch }: { filters: UniversityListFilters; onPatch: (patch: Partial<UniversityListFilters>) => void }) {
  const t = useTranslations("universities");
  const tf = useTranslations("universities.filters");
  return (
    <>
      <Select value={filters.doctorate ?? "all"} onValueChange={(v) => onPatch({ doctorate: v as DoctorateFilter })}>
        <SelectTrigger aria-label={tf("doctorateLabel")} className="w-full sm:w-44"><SelectValue placeholder={tf("doctorateAll")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{tf("doctorateAll")}</SelectItem>
          <SelectItem value="yes">{tf("doctorateYes")}</SelectItem>
          <SelectItem value="no">{tf("doctorateNo")}</SelectItem>
        </SelectContent>
      </Select>
      <Select value={filters.teachingLang || "all"} onValueChange={(v) => onPatch({ teachingLang: v === "all" ? "" : v })}>
        <SelectTrigger aria-label={tf("languageLabel")} className="w-full sm:w-44"><SelectValue placeholder={tf("allLanguages")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{tf("allLanguages")}</SelectItem>
          {TEACHING_LANGUAGES.map((lang) => <SelectItem key={lang} value={lang}>{t(`languages.${lang}`)}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={filters.sort ?? "name_asc"} onValueChange={(v) => onPatch({ sort: v as UniversitySortKey })}>
        <SelectTrigger aria-label={tf("sortLabel")} className="w-full sm:w-40"><SelectValue placeholder={tf("sortNameAsc")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="name_asc">{tf("sortNameAsc")}</SelectItem>
          <SelectItem value="name_desc">{tf("sortNameDesc")}</SelectItem>
          <SelectItem value="city_asc">{tf("sortCityAsc")}</SelectItem>
        </SelectContent>
      </Select>
    </>
  );
}

function SecondaryFiltersRow({ filters, onPatch, onReset }: { filters: UniversityListFilters; onPatch: (patch: Partial<UniversityListFilters>) => void; onReset: () => void }) {
  const tf = useTranslations("universities.filters");
  const view: UniversityViewMode = filters.view === "table" ? "table" : "cards";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SecondarySelectControls filters={filters} onPatch={onPatch} />
      <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 text-sm text-foreground sm:min-h-0">
        <input type="checkbox" checked={Boolean(filters.usedOnly)} onChange={(e) => onPatch({ usedOnly: e.target.checked })} className="size-4 accent-primary" />
        <span>{tf("usedByAgency")}</span>
      </label>
      <div className="ms-auto flex items-center gap-1.5">
        <Button type="button" variant={view === "cards" ? "default" : "outline"} size="sm" onClick={() => onPatch({ view: "cards" })}>
          <LayoutGrid className="size-4" aria-hidden="true" /><span>{tf("viewCards")}</span>
        </Button>
        <Button type="button" variant={view === "table" ? "default" : "outline"} size="sm" onClick={() => onPatch({ view: "table" })}>
          <TableIcon className="size-4" aria-hidden="true" /><span>{tf("viewTable")}</span>
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw className="size-4" aria-hidden="true" /><span>{tf("reset")}</span>
        </Button>
      </div>
    </div>
  );
}

export function CountryFiltersBar(props: CountryFiltersBarProps) {
  const [searchValue, setSearchValue] = React.useState(props.filters.q ?? "");

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    props.onPatchFilters({ q: searchValue.trim() });
  }

  return (
    <Card>
      <CardContent className="space-y-3 pt-4">
        <PrimaryFiltersRow
          filters={props.filters}
          searchValue={searchValue}
          onSearchChange={setSearchValue}
          onSearchSubmit={handleSearchSubmit}
          levels={props.levels}
          fields={props.fields}
          cityRegionOptions={props.cityRegionOptions}
          onPatch={props.onPatchFilters}
        />
        <SecondaryFiltersRow
          filters={props.filters}
          onPatch={props.onPatchFilters}
          onReset={() => {
            setSearchValue("");
            props.onResetFilters();
          }}
        />
      </CardContent>
    </Card>
  );
}
