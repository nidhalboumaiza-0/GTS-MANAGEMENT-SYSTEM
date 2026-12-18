"use client";

import * as React from "react";
import { History } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  DEFAULT_FILTER_ACTIONS,
  KNOWN_ACTION_KEYS,
  KNOWN_FIELD_KEYS,
} from "../constants";
import {
  formatActivityEntry,
  type FormatActivityHelpers,
} from "../format-activity";
import type { ActivityHistoryResult } from "../types";
import { ActivityEventCard } from "./activity-event-card";
import {
  ActivityFiltersBar,
  type ActivityFilterState,
} from "./activity-filters-bar";

const DOC_STATUS_SET = new Set([
  "missing",
  "received",
  "to_translate",
  "translated",
  "validated",
  "rejected",
]);
const FILE_STATUS_SET = new Set(["open", "completed", "archived"]);
const APP_STATUS_SET = new Set(["preparing", "submitted", "accepted", "refused", "withdrawn"]);

function useActivityHelpers(): FormatActivityHelpers {
  const t = useTranslations("activity");
  const tAuth = useTranslations("auth");
  const tStatuses = useTranslations("statuses");

  return React.useMemo(
    () => ({
      unknownActor: t("fallbacks.unknownActor"),
      unknownStudent: t("fallbacks.unknownStudent"),
      unknownDocument: t("fallbacks.unknownDocument"),
      unknownStaff: t("fallbacks.unknownStaff"),
      unknownConfig: t("fallbacks.unknownConfig"),
      emptyValue: t("fallbacks.emptyValue"),
      boolTrue: t("values.yes"),
      boolFalse: t("values.no"),
      roleLabel: (role: string) =>
        role === "admin" || role === "employee" ? tAuth(`roles.${role}`) : role,
      docStatusLabel: (status: string) =>
        DOC_STATUS_SET.has(status) ? tStatuses(`document.${status}`) : status,
      fileStatusLabel: (status: string) =>
        FILE_STATUS_SET.has(status) ? tStatuses(`file.${status}`) : status,
      appStatusLabel: (status: string) =>
        APP_STATUS_SET.has(status) ? tStatuses(`application.${status}`) : status,
      fileKindLabel: (kind: string) =>
        kind === "translation" ? t("kinds.translation") : t("kinds.original"),
      fieldLabel: (field: string) =>
        KNOWN_FIELD_KEYS.has(field) ? t(`fields.${field}`) : field,
      message: (key: string, values: Record<string, string>) =>
        t(`messages.${key}`, values),
      itemLabelStudent: t("items.student"),
      itemLabelStaff: t("items.staff"),
      itemLabelConfig: t("items.config"),
    }),
    [t, tAuth, tStatuses],
  );
}

function buildFilterUrl(
  targetPath: string,
  next: ActivityFilterState,
  preservedParams?: Record<string, string>,
): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(preservedParams ?? {})) {
    if (v) params.set(k, v);
  }
  if (next.action && next.action !== "all") params.set("action", next.action);
  if (next.studentId && next.studentId !== "all") {
    params.set("studentId", next.studentId);
  }
  if (next.fromDate) params.set("from", next.fromDate);
  if (next.toDate) params.set("to", next.toDate);
  const qs = params.toString();
  return qs ? `${targetPath}?${qs}` : targetPath;
}

function useActivityFilterState(
  basePath: string | undefined,
  currentFilters: ActivityFilterState,
  preservedParams?: Record<string, string>,
) {
  const router = useRouter();
  const pathname = usePathname();
  const targetPath = basePath ?? pathname;

  function updateFilter(patch: Partial<ActivityFilterState>) {
    const url = buildFilterUrl(
      targetPath,
      { ...currentFilters, ...patch },
      preservedParams,
    );
    router.replace(url, { scroll: false });
  }

  function clearFilters() {
    updateFilter({ action: "all", studentId: "", fromDate: "", toDate: "" });
  }

  const hasActiveFilters = Boolean(
    (currentFilters.action && currentFilters.action !== "all") ||
      (currentFilters.studentId && currentFilters.studentId !== "all") ||
      currentFilters.fromDate ||
      currentFilters.toDate,
  );

  return { updateFilter, clearFilters, hasActiveFilters };
}

function ActivityTimelineList({
  items,
  lookups,
  helpers,
  hasActiveFilters,
  onClearFilters,
  getActionLabel,
}: {
  items: ActivityHistoryResult["items"];
  lookups: ActivityHistoryResult["lookups"];
  helpers: FormatActivityHelpers;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  getActionLabel: (action: string) => string;
}) {
  const t = useTranslations("activity");
  const locale = useLocale() as AppLocale;

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<History className="size-6" aria-hidden="true" />}
        title={t("empty.title")}
        description={
          hasActiveFilters ? t("empty.filteredDescription") : t("empty.description")
        }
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
      {items.map((item) => (
        <ActivityEventCard
          key={item.id}
          item={item}
          formatted={formatActivityEntry(item, locale, lookups, helpers)}
          actionLabel={getActionLabel(item.action)}
        />
      ))}
    </ul>
  );
}

export function ActivityHistoryPanel({
  data,
  basePath,
  currentFilters,
  preservedParams,
}: {
  data: ActivityHistoryResult;
  basePath?: string;
  currentFilters: ActivityFilterState;
  preservedParams?: Record<string, string>;
}) {
  const t = useTranslations("activity");
  const helpers = useActivityHelpers();
  const { updateFilter, clearFilters, hasActiveFilters } = useActivityFilterState(
    basePath,
    currentFilters,
    preservedParams,
  );
  const actionOptions = React.useMemo(
    () => Array.from(new Set<string>([...DEFAULT_FILTER_ACTIONS, ...data.availableActions])),
    [data.availableActions],
  );
  const getActionLabel = (action: string) =>
    KNOWN_ACTION_KEYS.has(action) ? t(`actions.${action}`) : action;

  return (
    <div className="space-y-4">
      <ActivityFiltersBar
        filters={currentFilters}
        actionOptions={actionOptions}
        studentOptions={data.studentOptions}
        totalCount={data.totalCount}
        hasActiveFilters={hasActiveFilters}
        getActionLabel={getActionLabel}
        onUpdateFilter={updateFilter}
        onClearFilters={clearFilters}
      />
      <ActivityTimelineList
        items={data.items}
        lookups={data.lookups}
        helpers={helpers}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        getActionLabel={getActionLabel}
      />
    </div>
  );
}
