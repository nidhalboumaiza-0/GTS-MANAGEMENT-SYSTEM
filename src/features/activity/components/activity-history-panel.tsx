"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Pagination } from "@/components/ui/pagination";
import { usePageHref } from "@/components/ui/use-pagination";
import {
  DEFAULT_FILTER_ACTIONS,
  KNOWN_ACTION_KEYS,
  KNOWN_FIELD_KEYS,
} from "../constants";
import type { FormatActivityHelpers } from "../format-activity";
import type { ActivityHistoryResult } from "../types";
import { ActivityFiltersBar, type ActivityFilterState } from "./activity-filters-bar";
import { ActivityTimeline, type HistoryContext } from "./activity-timeline";
import { buildFilterUrl, useActivityFilterState } from "./use-activity-filters";

const DOC_STATUS_SET = new Set(["missing", "received", "to_translate", "translated", "validated", "rejected"]);
const FILE_STATUS_SET = new Set(["open", "completed", "archived"]);
const APP_STATUS_SET = new Set(["preparing", "submitted", "accepted", "refused", "withdrawn"]);

function useActivityHelpers(): FormatActivityHelpers {
  const t = useTranslations("activity");
  const tAuth = useTranslations("auth");
  const tStatuses = useTranslations("statuses");

  return React.useMemo(
    () => ({
      unknownActor: t("fallbacks.unknownActor"),
      aiActor: t("fallbacks.aiActor"),
      unknownStudent: t("fallbacks.unknownStudent"),
      unknownDocument: t("fallbacks.unknownDocument"),
      unknownStaff: t("fallbacks.unknownStaff"),
      unknownConfig: t("fallbacks.unknownConfig"),
      emptyValue: t("fallbacks.emptyValue"),
      boolTrue: t("values.yes"),
      boolFalse: t("values.no"),
      roleLabel: (role) => (role === "admin" || role === "employee" ? tAuth(`roles.${role}`) : role),
      docStatusLabel: (s) => (DOC_STATUS_SET.has(s) ? tStatuses(`document.${s}`) : s),
      fileStatusLabel: (s) => (FILE_STATUS_SET.has(s) ? tStatuses(`file.${s}`) : s),
      appStatusLabel: (s) => (APP_STATUS_SET.has(s) ? tStatuses(`application.${s}`) : s),
      fileKindLabel: (k) => (k === "translation" ? t("kinds.translation") : t("kinds.original")),
      fieldLabel: (f) => (KNOWN_FIELD_KEYS.has(f) ? t(`fields.${f}`) : f),
      message: (key, values) => t(`messages.${key}`, values),
      itemLabelStudent: t("items.student"),
      itemLabelStaff: t("items.staff"),
      itemLabelConfig: t("items.config"),
    }),
    [t, tAuth, tStatuses],
  );
}

function ActivityPagination({ data }: { data: ActivityHistoryResult }) {
  const pageHref = usePageHref();
  return (
    <Pagination
      page={data.page}
      totalPages={data.totalPages}
      totalItems={data.totalCount}
      pageSize={data.pageSize}
      getHref={pageHref}
    />
  );
}

interface ActivityHistoryPanelProps {
  data: ActivityHistoryResult;
  basePath?: string;
  currentFilters: ActivityFilterState;
  preservedParams?: Record<string, string>;
  showEmployeeFilter?: boolean;
  fixedActorId?: string;
  fixedStudentId?: string;
}

/** On a student's or an employee's own page, that person is fixed and is not a filter. */
function useHistoryScope(props: ActivityHistoryPanelProps) {
  const locale = useLocale();
  const context: HistoryContext = props.fixedStudentId ? "student" : props.fixedActorId ? "staff" : "all";
  const filters = props.fixedStudentId ? { ...props.currentFilters, studentId: "" } : props.currentFilters;
  const exportFilters = {
    ...props.currentFilters,
    actorId: props.fixedActorId ?? props.currentFilters.actorId,
    studentId: props.fixedStudentId ?? props.currentFilters.studentId,
  };
  return { context, filters, exportHref: buildFilterUrl("/api/exports/activity", exportFilters, { locale }) };
}

export function ActivityHistoryPanel(props: ActivityHistoryPanelProps) {
  const t = useTranslations("activity");
  const helpers = useActivityHelpers();
  const { context, filters, exportHref } = useHistoryScope(props);
  const fs = useActivityFilterState(props.basePath, filters, props.preservedParams, props.showEmployeeFilter);
  const actionOptions = React.useMemo(
    () => Array.from(new Set<string>([...DEFAULT_FILTER_ACTIONS, ...props.data.availableActions])),
    [props.data.availableActions],
  );
  const getActionLabel = (action: string) => (KNOWN_ACTION_KEYS.has(action) ? t(`actions.${action}`) : action);

  return (
    <div className="space-y-4">
      <ActivityFiltersBar
        filters={filters}
        showStudentFilter={!props.fixedStudentId}
        actionOptions={actionOptions}
        studentOptions={props.data.studentOptions}
        staffOptions={props.data.staffOptions}
        showEmployeeFilter={props.showEmployeeFilter}
        exportHref={exportHref}
        totalCount={props.data.totalCount}
        hasActiveFilters={fs.hasActiveFilters}
        getActionLabel={getActionLabel}
        onUpdateFilter={fs.updateFilter}
        onClearFilters={fs.clearFilters}
      />
      <ActivityTimeline
        data={props.data}
        context={context}
        helpers={helpers}
        hasActiveFilters={fs.hasActiveFilters}
        onClearFilters={fs.clearFilters}
        getActionLabel={getActionLabel}
      />
      <ActivityPagination data={props.data} />
    </div>
  );
}
