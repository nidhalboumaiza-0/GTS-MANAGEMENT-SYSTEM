"use client";

import * as React from "react";
import { Download, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ActivityStudentOption } from "../types";

export interface ActivityFilterState {
  actorId?: string;
  action: string;
  studentId: string;
  fromDate: string;
  toDate: string;
}

interface ActivityFiltersBarProps {
  filters: ActivityFilterState;
  actionOptions: string[];
  studentOptions: ActivityStudentOption[];
  staffOptions?: ActivityStudentOption[];
  showEmployeeFilter?: boolean;
  showStudentFilter?: boolean;
  exportHref?: string;
  totalCount: number;
  hasActiveFilters: boolean;
  getActionLabel: (action: string) => string;
  onUpdateFilter: (patch: Partial<ActivityFilterState>) => void;
  onClearFilters: () => void;
}

function EmployeeFilterField({
  value,
  staffOptions,
  onChange,
}: {
  value: string;
  staffOptions: ActivityStudentOption[];
  onChange: (actorId: string) => void;
}) {
  const t = useTranslations("activity");
  const empFilterId = React.useId();

  return (
    <FormField id={empFilterId} label={t("filters.employee")}>
      <Select value={value || "all"} onValueChange={onChange}>
        <SelectTrigger id={empFilterId}>
          <SelectValue placeholder={t("filters.allEmployees")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("filters.allEmployees")}</SelectItem>
          {staffOptions.map((staff) => (
            <SelectItem key={staff.id} value={staff.id}>
              {staff.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}

function ActionFilterField({
  value,
  actionOptions,
  getActionLabel,
  onChange,
}: {
  value: string;
  actionOptions: string[];
  getActionLabel: (action: string) => string;
  onChange: (action: string) => void;
}) {
  const t = useTranslations("activity");
  const actionFilterId = React.useId();

  return (
    <FormField id={actionFilterId} label={t("filters.action")}>
      <Select value={value || "all"} onValueChange={onChange}>
        <SelectTrigger id={actionFilterId}>
          <SelectValue placeholder={t("filters.allActions")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("filters.allActions")}</SelectItem>
          {actionOptions.map((action) => (
            <SelectItem key={action} value={action}>
              {getActionLabel(action)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}

function ActionAndStudentFilters({
  filters,
  actionOptions,
  studentOptions,
  staffOptions = [],
  showEmployeeFilter = false,
  showStudentFilter = true,
  getActionLabel,
  onUpdateFilter,
}: Pick<
  ActivityFiltersBarProps,
  "filters" | "actionOptions" | "studentOptions" | "staffOptions" | "showEmployeeFilter" | "showStudentFilter" | "getActionLabel" | "onUpdateFilter"
>) {
  const t = useTranslations("activity");
  const studentFilterId = React.useId();

  return (
    <>
      {showEmployeeFilter ? (
        <EmployeeFilterField
          value={filters.actorId ?? "all"}
          staffOptions={staffOptions}
          onChange={(actorId) => onUpdateFilter({ actorId: actorId === "all" ? "" : actorId })}
        />
      ) : null}
      <ActionFilterField
        value={filters.action}
        actionOptions={actionOptions}
        getActionLabel={getActionLabel}
        onChange={(action) => onUpdateFilter({ action })}
      />
      {showStudentFilter ? (
        <FormField id={studentFilterId} label={t("filters.student")}>
          <Combobox
            id={studentFilterId}
            options={studentOptions.map((s) => ({ value: s.id, label: s.label }))}
            value={filters.studentId}
            onValueChange={(studentId) => onUpdateFilter({ studentId })}
            placeholder={t("filters.allStudents")}
            searchPlaceholder={t("filters.searchStudent")}
            emptyText={t("filters.noStudents")}
          />
        </FormField>
      ) : null}
    </>
  );
}

function DateRangeFilters({
  filters,
  onUpdateFilter,
}: Pick<ActivityFiltersBarProps, "filters" | "onUpdateFilter">) {
  const t = useTranslations("activity");
  const fromFilterId = React.useId();
  const toFilterId = React.useId();

  return (
    <>
      <FormField id={fromFilterId} label={t("filters.fromDate")}>
        <DatePicker id={fromFilterId} value={filters.fromDate} onValueChange={(value) => onUpdateFilter({ fromDate: value })} placeholder={t("filters.fromPlaceholder")} />
      </FormField>
      <FormField id={toFilterId} label={t("filters.toDate")}>
        <DatePicker id={toFilterId} value={filters.toDate} onValueChange={(value) => onUpdateFilter({ toDate: value })} placeholder={t("filters.toPlaceholder")} />
      </FormField>
    </>
  );
}

export function ActivityFiltersBar(props: ActivityFiltersBarProps) {
  const t = useTranslations("activity");
  const hasFiveFilters = props.showEmployeeFilter && props.showStudentFilter !== false;
  const colsClass = hasFiveFilters
    ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
    : "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <Card>
      <CardContent className="p-4">
        <div className={colsClass}>
          <ActionAndStudentFilters {...props} />
          <DateRangeFilters filters={props.filters} onUpdateFilter={props.onUpdateFilter} />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground tabular-nums">
            {t("totalEvents", { count: props.totalCount })}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {props.hasActiveFilters ? (
              <Button type="button" variant="ghost" size="sm" onClick={props.onClearFilters}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{t("filters.reset")}</span>
              </Button>
            ) : null}
            {props.exportHref ? (
              <Button asChild variant="outline" size="sm">
                <a href={props.exportHref} download>
                  <Download className="size-3.5" aria-hidden="true" />
                  <span>{t("actions.exportCsv")}</span>
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
