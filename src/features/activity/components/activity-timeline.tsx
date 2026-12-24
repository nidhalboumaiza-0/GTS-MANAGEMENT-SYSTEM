"use client";

import { History } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { AppLocale } from "@/i18n/routing";
import { formatActivityEntry, type FormatActivityHelpers } from "../format-activity";
import type { ActivityHistoryResult, ActivityLogItem } from "../types";
import { ActivityEventRow } from "./activity-event-row";

/** Whose history this is: the names already on the page are not repeated on each line. */
export type HistoryContext = "all" | "staff" | "student";

interface TimelineProps {
  data: ActivityHistoryResult;
  context: HistoryContext;
  helpers: FormatActivityHelpers;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  getActionLabel: (action: string) => string;
}

interface ActivityDay {
  day: string;
  items: ActivityLogItem[];
}

const TUNIS_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" });

function groupByDay(items: ActivityLogItem[]): ActivityDay[] {
  const groups: ActivityDay[] = [];
  for (const item of items) {
    const day = TUNIS_DAY.format(new Date(item.created_at));
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

function EmptyTimeline({ hasActiveFilters, onClearFilters }: Pick<TimelineProps, "hasActiveFilters" | "onClearFilters">) {
  const t = useTranslations("activity");
  return (
    <EmptyState
      icon={<History className="size-6" aria-hidden="true" />}
      title={t("empty.title")}
      description={t(hasActiveFilters ? "empty.filteredDescription" : "empty.description")}
      action={hasActiveFilters ? <Button type="button" variant="outline" onClick={onClearFilters}>{t("filters.reset")}</Button> : undefined}
    />
  );
}

function DaySection({ group, data, context, helpers, getActionLabel }: { group: ActivityDay } & Pick<TimelineProps, "data" | "context" | "helpers" | "getActionLabel">) {
  const locale = useLocale() as AppLocale;
  const format = useFormatter();
  return (
    <section className="border-t border-border first:border-t-0">
      <h3 className="border-b border-border bg-surface-subtle px-4 py-2.5 text-sm font-semibold text-foreground sm:px-6">
        {format.dateTime(new Date(`${group.day}T12:00:00Z`), { dateStyle: "full", timeZone: "Africa/Tunis" })}
      </h3>
      <ul className="divide-y divide-border">
        {group.items.map((item) => (
          <ActivityEventRow
            key={item.id}
            item={item}
            formatted={formatActivityEntry(item, locale, data.lookups, helpers)}
            actionLabel={getActionLabel(item.action)}
            showActor={context === "all"}
            showItem={context !== "student"}
          />
        ))}
      </ul>
    </section>
  );
}

/** Everything that happened, newest first, one block per day. */
export function ActivityTimeline(props: TimelineProps) {
  const t = useTranslations("activity");
  if (props.data.items.length === 0) {
    return <EmptyTimeline hasActiveFilters={props.hasActiveFilters} onClearFilters={props.onClearFilters} />;
  }
  return (
    <Card role="group" aria-label={t("timelineLabel")} className="overflow-hidden">
      {groupByDay(props.data.items).map((group) => (
        <DaySection key={group.day} group={group} data={props.data} context={props.context} helpers={props.helpers} getActionLabel={props.getActionLabel} />
      ))}
    </Card>
  );
}
