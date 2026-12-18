"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  APPLICATION_STATUS_FILTER_OPTIONS,
  type ApplicationStatusFilter,
  type BooleanFilter,
  type StudentsFilterState,
} from "../search-filters";
import type { StudentFileStatus, StudentsFilterOptions } from "../types";

export interface SelectOptionItem {
  value: string;
  label: React.ReactNode;
}

export function FilterSelectField({
  id,
  label,
  value,
  allLabel,
  items,
  disabled = false,
  onChange,
}: {
  id: string;
  label: string;
  value: string | undefined;
  allLabel: string;
  items: SelectOptionItem[];
  disabled?: boolean;
  onChange: (value: string | undefined) => void;
}) {
  return (
    <FormField id={id} label={label}>
      <Select value={value ?? "all"} disabled={disabled} onValueChange={(v) => onChange(v === "all" ? undefined : v)}>
        <SelectTrigger id={id}><SelectValue placeholder={allLabel} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{allLabel}</SelectItem>
          {items.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </FormField>
  );
}

const FILE_STATUSES: StudentFileStatus[] = ["open", "completed", "archived"];

function VisaAndFeeFilters({
  filters,
  onPatch,
}: {
  filters: StudentsFilterState;
  onPatch: (patch: Partial<StudentsFilterState>) => void;
}) {
  const t = useTranslations("students");
  const yesNoItems: SelectOptionItem[] = [{ value: "yes", label: t("filters.yes") }, { value: "no", label: t("filters.no") }];
  const fileStatusItems: SelectOptionItem[] = FILE_STATUSES.map((st) => ({ value: st, label: t(`filters.fileStatusValues.${st}`) }));

  return (
    <>
      <FilterSelectField
        id="filter-has-visa" label={t("filters.hasVisa")} value={filters.hasVisa} allLabel={t("filters.any")} items={yesNoItems}
        onChange={(v) => onPatch({ hasVisa: v as BooleanFilter | undefined, visaStatus: v === "no" ? undefined : filters.visaStatus })}
      />
      <FilterSelectField
        id="filter-visa-status" label={t("filters.visaStatus")} value={filters.visaStatus} allLabel={t("filters.allFileStatuses")}
        items={fileStatusItems} disabled={filters.hasVisa === "no"} onChange={(v) => onPatch({ visaStatus: v as StudentFileStatus | undefined })}
      />
      <FilterSelectField
        id="filter-has-scholarship" label={t("filters.hasScholarship")} value={filters.hasScholarship} allLabel={t("filters.any")}
        items={yesNoItems} onChange={(v) => onPatch({ hasScholarship: v as BooleanFilter | undefined })}
      />
      <div className="flex items-end pb-1.5">
        <label className="flex min-h-control cursor-pointer items-center gap-2 rounded-control border border-input bg-surface px-3 text-sm text-foreground">
          <input type="checkbox" checked={filters.owedOnly} onChange={(e) => onPatch({ owedOnly: e.target.checked })} className="size-4 rounded-sm border-border-strong accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <span>{t("filters.owedOnly")}</span>
        </label>
      </div>
    </>
  );
}

export function AdvancedFilterFields({
  filters,
  options,
  onPatch,
}: {
  filters: StudentsFilterState;
  options: StudentsFilterOptions;
  onPatch: (patch: Partial<StudentsFilterState>) => void;
}) {
  const t = useTranslations("students");
  const fieldOpts: ComboboxOption[] = options.studyFields.map((f) => ({ value: f.id, label: f.name }));
  const universityOpts: ComboboxOption[] = options.universities.map((u) => ({ value: u.id, label: u.name }));

  return (
    <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4">
      <FilterSelectField
        id="filter-staff" label={t("filters.assignedTo")} value={filters.assignedTo}
        allLabel={t("filters.allStaff")} items={options.staffMembers.map((s) => ({ value: s.id, label: s.fullName }))}
        onChange={(v) => onPatch({ assignedTo: v })}
      />
      <FormField id="filter-field" label={t("filters.field")}>
        <Combobox id="filter-field" options={fieldOpts} value={filters.fieldId ?? ""} onValueChange={(v) => onPatch({ fieldId: v || undefined })} placeholder={t("filters.allFields")} clearable />
      </FormField>
      <FormField id="filter-university" label={t("filters.university")}>
        <Combobox id="filter-university" options={universityOpts} value={filters.universityId ?? ""} onValueChange={(v) => onPatch({ universityId: v || undefined })} placeholder={t("filters.allUniversities")} clearable />
      </FormField>
      <FilterSelectField
        id="filter-app-status" label={t("filters.appStatus")} value={filters.appStatus}
        allLabel={t("filters.allAppStatuses")} items={APPLICATION_STATUS_FILTER_OPTIONS.map((st) => ({ value: st, label: t(`filters.appStatusValues.${st}`) }))}
        onChange={(v) => onPatch({ appStatus: v as ApplicationStatusFilter | undefined })}
      />
      <VisaAndFeeFilters filters={filters} onPatch={onPatch} />
    </div>
  );
}
