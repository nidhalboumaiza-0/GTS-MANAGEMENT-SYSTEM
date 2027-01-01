"use client";

import * as React from "react";
import { RotateCcw, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TRAINING_LANGUAGES, TRAINING_OWNERSHIP_VALUES, TRAINING_TRISTATE_VALUES } from "../helpers";
import type { TrainingListFilters, TrainingOwnership, TrainingRefOption, TriState } from "../types";

const ALL = "__all__";

function FilterSelect({ label, value, placeholder, options, onChange }: {
  label: string; value?: string; placeholder: string;
  options: Array<{ value: string; label: string }>; onChange: (val: string | undefined) => void;
}) {
  return (
    <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
      <SelectTrigger aria-label={label} className="w-full sm:w-44"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function SearchFormRow({ initialQ, onSearch, onReset }: { initialQ: string; onSearch: (q?: string) => void; onReset: () => void }) {
  const t = useTranslations("trainingCentres");
  const [draft, setDraft] = React.useState(initialQ);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSearch(draft.trim() || undefined); }} className="flex flex-col gap-2 sm:flex-row">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("filters.searchPlaceholder")} aria-label={t("filters.searchLabel")} className="ps-9" />
      </div>
      <Button type="submit" variant="outline">{t("actions.search")}</Button>
      <Button type="button" variant="ghost" onClick={onReset}><RotateCcw className="size-4" aria-hidden="true" /><span>{t("actions.reset")}</span></Button>
    </form>
  );
}

export function TrainingFiltersBar({
  filters, fields, cityRegionOptions, isAdmin, onUpdate, onReset,
}: {
  filters: TrainingListFilters; fields: TrainingRefOption[]; cityRegionOptions: string[]; isAdmin: boolean;
  onUpdate: (patch: Partial<TrainingListFilters>) => void; onReset: () => void;
}) {
  const t = useTranslations("trainingCentres");
  return (
    <div className="space-y-3 rounded-card border border-border bg-surface p-4">
      <SearchFormRow key={filters.q ?? ""} initialQ={filters.q ?? ""} onSearch={(q) => onUpdate({ q, page: 1 })} onReset={onReset} />
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label={t("filters.domainLabel")} value={filters.fieldCode} placeholder={t("filters.allDomains")} options={fields.map((f) => ({ value: f.code, label: f.name }))} onChange={(fieldCode) => onUpdate({ fieldCode, page: 1 })} />
        <FilterSelect label={t("filters.locationLabel")} value={filters.cityOrRegion} placeholder={t("filters.allLocations")} options={cityRegionOptions.map((loc) => ({ value: loc, label: loc }))} onChange={(cityOrRegion) => onUpdate({ cityOrRegion, page: 1 })} />
        <FilterSelect label={t("filters.languageLabel")} value={filters.teachingLang} placeholder={t("filters.allLanguages")} options={TRAINING_LANGUAGES.map((l) => ({ value: l, label: t(`languages.${l}`) }))} onChange={(teachingLang) => onUpdate({ teachingLang, page: 1 })} />
        <FilterSelect label={t("filters.visaLabel")} value={filters.studentVisa} placeholder={t("filters.allVisa")} options={TRAINING_TRISTATE_VALUES.map((v) => ({ value: v, label: t(`status.visa.${v}`) }))} onChange={(v) => onUpdate({ studentVisa: v as TriState | undefined, page: 1 })} />
        <FilterSelect label={t("filters.nonEuLabel")} value={filters.acceptsNonEu} placeholder={t("filters.allNonEu")} options={TRAINING_TRISTATE_VALUES.map((v) => ({ value: v, label: t(`status.nonEu.${v}`) }))} onChange={(v) => onUpdate({ acceptsNonEu: v as TriState | undefined, page: 1 })} />
        <FilterSelect label={t("filters.ownershipLabel")} value={filters.ownership} placeholder={t("filters.allOwnership")} options={TRAINING_OWNERSHIP_VALUES.map((o) => ({ value: o, label: t(`ownership.${o}`) }))} onChange={(v) => onUpdate({ ownership: v as TrainingOwnership | undefined, page: 1 })} />
        <FilterSelect label={t("filters.apprenticeshipLabel")} value={filters.apprenticeship} placeholder={t("filters.allApprenticeship")} options={[{ value: "yes", label: t("filters.apprenticeshipYes") }, { value: "no", label: t("filters.apprenticeshipNo") }]} onChange={(v) => onUpdate({ apprenticeship: v as "yes" | "no" | undefined, page: 1 })} />
        {isAdmin ? <Button type="button" size="sm" variant={filters.showInactive ? "default" : "outline"} onClick={() => onUpdate({ showInactive: !filters.showInactive, page: 1 })}>{t("filters.showInactive")}</Button> : null}
      </div>
    </div>
  );
}
