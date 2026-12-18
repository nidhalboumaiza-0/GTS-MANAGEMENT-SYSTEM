"use client";

import { RotateCcw, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { buildStudentsHref, type StudentsFilterState } from "../search-filters";
import type { StudentsFilterOptions } from "../types";

interface FilterChipItem {
  key: string;
  label: string;
  clearPatch: Partial<StudentsFilterState>;
}

function findLabel(list: Array<{ id: string; name: string }>, id: string): string {
  return list.find((x) => x.id === id)?.name ?? id;
}

function appendPrimaryChips(
  chips: FilterChipItem[],
  filters: StudentsFilterState,
  options: StudentsFilterOptions,
  t: (key: string) => string,
  formatMonth: (month: number) => string,
) {
  if (filters.q) chips.push({ key: "q", label: `${t("filters.applySearch")}: "${filters.q}"`, clearPatch: { q: undefined } });
  if (filters.countryCode) {
    const name = options.countries.find((c) => c.code === filters.countryCode)?.name ?? filters.countryCode.toUpperCase();
    chips.push({ key: "country", label: `${t("filters.country")}: ${name}`, clearPatch: { countryCode: undefined } });
  }
  if (filters.year) chips.push({ key: "year", label: `${t("filters.year")}: ${filters.year}`, clearPatch: { year: undefined } });
  if (filters.month) chips.push({ key: "month", label: `${t("filters.month")}: ${formatMonth(filters.month)}`, clearPatch: { month: undefined } });
  if (filters.levelCode) {
    const name = options.levels.find((l) => l.code === filters.levelCode)?.name ?? filters.levelCode;
    chips.push({ key: "level", label: `${t("filters.level")}: ${name}`, clearPatch: { levelCode: undefined } });
  }
  if (filters.status) chips.push({ key: "status", label: `${t("filters.fileStatus")}: ${t(`filters.fileStatusValues.${filters.status}`)}`, clearPatch: { status: undefined } });
}

function appendAppAndStaffChips(
  chips: FilterChipItem[],
  filters: StudentsFilterState,
  options: StudentsFilterOptions,
  t: (key: string, values?: Record<string, string>) => string,
) {
  if (filters.assignedTo) {
    const name = options.staffMembers.find((s) => s.id === filters.assignedTo)?.fullName ?? filters.assignedTo;
    chips.push({ key: "assignedTo", label: `${t("filters.assignedTo")}: ${name}`, clearPatch: { assignedTo: undefined } });
  }
  if (filters.fieldId) chips.push({ key: "field", label: `${t("filters.field")}: ${findLabel(options.studyFields, filters.fieldId)}`, clearPatch: { fieldId: undefined } });
  if (filters.universityId) chips.push({ key: "university", label: `${t("filters.university")}: ${findLabel(options.universities, filters.universityId)}`, clearPatch: { universityId: undefined } });
  if (filters.appStatus) chips.push({ key: "appStatus", label: `${t("filters.appStatus")}: ${t(`filters.appStatusValues.${filters.appStatus}`)}`, clearPatch: { appStatus: undefined } });
  if (filters.owedOnly) chips.push({ key: "owed", label: t("filters.owedOnly"), clearPatch: { owedOnly: false, owedDays: undefined } });
  if (filters.owedDays && !filters.owedOnly) chips.push({ key: "owedDays", label: t("filters.owedDaysLabel", { days: String(filters.owedDays) }), clearPatch: { owedDays: undefined } });
}

function appendFileAndAttentionChips(
  chips: FilterChipItem[],
  filters: StudentsFilterState,
  options: StudentsFilterOptions,
  t: (key: string) => string,
) {
  if (filters.hasVisa) chips.push({ key: "hasVisa", label: `${t("filters.hasVisa")}: ${t(`filters.${filters.hasVisa}`)}`, clearPatch: { hasVisa: undefined } });
  if (filters.visaStatus) chips.push({ key: "visaStatus", label: `${t("filters.visaStatus")}: ${t(`filters.fileStatusValues.${filters.visaStatus}`)}`, clearPatch: { visaStatus: undefined } });
  if (filters.hasScholarship) chips.push({ key: "hasScholarship", label: `${t("filters.hasScholarship")}: ${t(`filters.${filters.hasScholarship}`)}`, clearPatch: { hasScholarship: undefined } });
  if (filters.scholarshipId) chips.push({ key: "scholarship", label: `${t("filters.scholarship")}: ${findLabel(options.scholarships, filters.scholarshipId)}`, clearPatch: { scholarshipId: undefined } });
  if (filters.missingDocs) chips.push({ key: "missingDocs", label: t("filters.missingDocsChip"), clearPatch: { missingDocs: undefined } });
  if (filters.passportExpiring) chips.push({ key: "passportExpiring", label: t("filters.passportExpiringChip"), clearPatch: { passportExpiring: undefined } });
}

function buildFilterChips(
  filters: StudentsFilterState,
  options: StudentsFilterOptions,
  t: (key: string, values?: Record<string, string>) => string,
  formatMonth: (month: number) => string,
): FilterChipItem[] {
  const chips: FilterChipItem[] = [];
  appendPrimaryChips(chips, filters, options, t, formatMonth);
  appendAppAndStaffChips(chips, filters, options, t);
  appendFileAndAttentionChips(chips, filters, options, t);
  return chips;
}

export function StudentsFilterChips({
  filters,
  filterOptions,
}: {
  filters: StudentsFilterState;
  filterOptions: StudentsFilterOptions;
}) {
  const t = useTranslations("students");
  const format = useFormatter();
  const router = useRouter();
  const formatMonth = (m: number) => format.dateTime(new Date(Date.UTC(2026, m - 1, 1)), { month: "long", timeZone: "UTC" });
  const chips = buildFilterChips(filters, filterOptions, t, formatMonth);

  if (chips.length === 0) return null;

  return (
    <div role="region" aria-label={t("filters.activeFiltersLabel")} className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          aria-label={t("filters.removeChip", { label: chip.label })}
          onClick={() => router.push(buildStudentsHref({ ...filters, ...chip.clearPatch, page: 1 }))}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-primary-border bg-primary-subtle px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>{chip.label}</span>
          <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </button>
      ))}
      <Button asChild variant="ghost" size="sm">
        <Link href={buildStudentsHref({ tab: filters.tab })}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>{t("filters.clearAll")}</span>
        </Link>
      </Button>
    </div>
  );
}
