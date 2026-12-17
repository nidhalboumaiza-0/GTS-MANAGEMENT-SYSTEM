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
import { formatActivityEntry } from "../format-activity";
import type { ActivityHistoryResult } from "../types";
import { ActivityEventCard } from "./activity-event-card";
import {
  ActivityFiltersBar,
  type ActivityFilterState,
} from "./activity-filters-bar";

interface ActivityHistoryPanelProps {
  data: ActivityHistoryResult;
  basePath?: string;
  currentFilters: ActivityFilterState;
  preservedParams?: Record<string, string>;
}

export function ActivityHistoryPanel({
  data,
  basePath,
  currentFilters,
  preservedParams,
}: ActivityHistoryPanelProps) {
  const t = useTranslations("activity");
  const tAuth = useTranslations("auth");
  const tStatuses = useTranslations("statuses");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const pathname = usePathname();
  const targetPath = basePath ?? pathname;

  function updateFilter(patch: Partial<ActivityFilterState>) {
    const next = { ...currentFilters, ...patch };
    const params = new URLSearchParams();
    if (preservedParams) {
      for (const [k, v] of Object.entries(preservedParams)) {
        if (v) params.set(k, v);
      }
    }
    if (next.action && next.action !== "all") {
      params.set("action", next.action);
    }
    if (next.studentId && next.studentId !== "all") {
      params.set("studentId", next.studentId);
    }
    if (next.fromDate) {
      params.set("from", next.fromDate);
    }
    if (next.toDate) {
      params.set("to", next.toDate);
    }

    const qs = params.toString();
    router.replace(qs ? `${targetPath}?${qs}` : targetPath, { scroll: false });
  }

  function clearFilters() {
    updateFilter({ action: "all", studentId: "", fromDate: "", toDate: "" });
  }

  const hasActiveFilters =
    (currentFilters.action && currentFilters.action !== "all") ||
    Boolean(currentFilters.studentId && currentFilters.studentId !== "all") ||
    Boolean(currentFilters.fromDate) ||
    Boolean(currentFilters.toDate);

  const actionOptions = React.useMemo(
    () =>
      Array.from(
        new Set<string>([...DEFAULT_FILTER_ACTIONS, ...data.availableActions]),
      ),
    [data.availableActions],
  );

  function getActionLabel(action: string): string {
    return KNOWN_ACTION_KEYS.has(action) ? t(`actions.${action}`) : action;
  }

  const helpers = React.useMemo(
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
        role === "admin" || role === "employee"
          ? tAuth(`roles.${role}`)
          : role,
      docStatusLabel: (status: string) =>
        [
          "missing",
          "received",
          "to_translate",
          "translated",
          "validated",
          "rejected",
        ].includes(status)
          ? tStatuses(`document.${status}`)
          : status,
      fileStatusLabel: (status: string) =>
        ["open", "completed", "archived"].includes(status)
          ? tStatuses(`file.${status}`)
          : status,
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

      {data.items.length === 0 ? (
        <EmptyState
          icon={<History className="size-6" aria-hidden="true" />}
          title={t("empty.title")}
          description={
            hasActiveFilters
              ? t("empty.filteredDescription")
              : t("empty.description")
          }
          action={
            hasActiveFilters ? (
              <Button type="button" variant="outline" onClick={clearFilters}>
                {t("filters.reset")}
              </Button>
            ) : undefined
          }
        />
      ) : (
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
      )}
    </div>
  );
}
