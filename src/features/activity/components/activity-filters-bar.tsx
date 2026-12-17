"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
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
  action: string;
  studentId: string;
  fromDate: string;
  toDate: string;
}

interface ActivityFiltersBarProps {
  filters: ActivityFilterState;
  actionOptions: string[];
  studentOptions: ActivityStudentOption[];
  totalCount: number;
  hasActiveFilters: boolean;
  getActionLabel: (action: string) => string;
  onUpdateFilter: (patch: Partial<ActivityFilterState>) => void;
  onClearFilters: () => void;
}

export function ActivityFiltersBar({
  filters,
  actionOptions,
  studentOptions,
  totalCount,
  hasActiveFilters,
  getActionLabel,
  onUpdateFilter,
  onClearFilters,
}: ActivityFiltersBarProps) {
  const t = useTranslations("activity");

  const actionFilterId = React.useId();
  const studentFilterId = React.useId();
  const fromFilterId = React.useId();
  const toFilterId = React.useId();

  return (
    <Card>
      <CardContent className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField id={actionFilterId} label={t("filters.action")}>
            <Select
              value={filters.action || "all"}
              onValueChange={(value) => onUpdateFilter({ action: value })}
            >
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

          <FormField id={studentFilterId} label={t("filters.student")}>
            <Combobox
              id={studentFilterId}
              options={studentOptions.map((s) => ({
                value: s.id,
                label: s.label,
              }))}
              value={filters.studentId}
              onValueChange={(value) => onUpdateFilter({ studentId: value })}
              placeholder={t("filters.allStudents")}
              searchPlaceholder={t("filters.searchStudent")}
              emptyText={t("filters.noStudents")}
            />
          </FormField>

          <FormField id={fromFilterId} label={t("filters.fromDate")}>
            <DatePicker
              id={fromFilterId}
              value={filters.fromDate}
              onValueChange={(value) => onUpdateFilter({ fromDate: value })}
              placeholder={t("filters.fromPlaceholder")}
            />
          </FormField>

          <FormField id={toFilterId} label={t("filters.toDate")}>
            <DatePicker
              id={toFilterId}
              value={filters.toDate}
              onValueChange={(value) => onUpdateFilter({ toDate: value })}
              placeholder={t("filters.toPlaceholder")}
            />
          </FormField>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground tabular-nums">
            {t("totalEvents", { count: totalCount })}
          </p>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{t("filters.reset")}</span>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
