"use client";

import * as React from "react";
import { History } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { usePageHref } from "@/components/ui/use-pagination";
import {
  DEFAULT_FILTER_ACTIONS,
  KNOWN_ACTION_KEYS,
  KNOWN_FIELD_KEYS,
} from "../constants";
import { formatActivityEntry, type FormatActivityHelpers } from "../format-activity";
import type { ActivityHistoryResult } from "../types";
import { ActivityEventCard } from "./activity-event-card";
import { ActivityFiltersBar, type ActivityFilterState } from "./activity-filters-bar";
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

function ActivityTimelineList({
  data,
  helpers,
  hasActiveFilters,
  onClearFilters,
  getActionLabel,
}: {
  data: ActivityHistoryResult;
  helpers: FormatActivityHelpers;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  getActionLabel: (action: string) => string;
}) {
  const t = useTranslations("activity");
  const locale = useLocale() as AppLocale;

  if (data.items.length === 0) {
    return (
      <EmptyState
        icon={<History className="size-6" aria-hidden="true" />}
        title={t("empty.title")}
        description={hasActiveFilters ? t("empty.filteredDescription") : t("empty.description")}
        action={
          hasActiveFilters ? (
            <Button type="button" variant="outline" onClick={onClearFilters}>
              {t("filters.reset")}
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <ul className="space-y-3" aria-label={t("timelineLabel")}>
      {data.items.map((item) => (
        <ActivityEventCard
          key={item.id}
          item={item}
          formatted={formatActivityEntry(item, locale, data.lookups, helpers)}
          actionLabel={getActionLabel(item.action)}
        />
      ))}
    </ul>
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

export function ActivityHistoryPanel(props: {
  data: ActivityHistoryResult;
  basePath?: string;
  currentFilters: ActivityFilterState;
  preservedParams?: Record<string, string>;
  showEmployeeFilter?: boolean;
  fixedActorId?: string;
  fixedStudentId?: string;
}) {
  const t = useTranslations("activity");
  const locale = useLocale() as AppLocale;
  const helpers = useActivityHelpers();
  const fs = useActivityFilterState(props.basePath, props.currentFilters, props.preservedParams, props.showEmployeeFilter);
  const actionOptions = React.useMemo(
    () => Array.from(new Set<string>([...DEFAULT_FILTER_ACTIONS, ...props.data.availableActions])),
    [props.data.availableActions],
  );
  const getActionLabel = (action: string) => (KNOWN_ACTION_KEYS.has(action) ? t(`actions.${action}`) : action);
  const exportFilters = {
    ...props.currentFilters,
    actorId: props.fixedActorId ?? props.currentFilters.actorId,
    studentId: props.fixedStudentId ?? props.currentFilters.studentId,
  };
  const exportHref = buildFilterUrl("/api/exports/activity", exportFilters, { locale });

  return (
    <div className="space-y-4">
      <ActivityFiltersBar
        filters={props.currentFilters}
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
      <ActivityTimelineList
        data={props.data}
        helpers={helpers}
        hasActiveFilters={fs.hasActiveFilters}
        onClearFilters={fs.clearFilters}
        getActionLabel={getActionLabel}
      />
      <ActivityPagination data={props.data} />
    </div>
  );
}
