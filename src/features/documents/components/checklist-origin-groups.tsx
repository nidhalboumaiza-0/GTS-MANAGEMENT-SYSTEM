"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, FolderPlus, Globe2, History, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ChecklistDocumentItem, DocumentChecklistStatus } from "../types";
import { DocumentRow, type DocumentRowProps } from "./document-row";

const STATUS_ACTION_ORDER: Record<DocumentChecklistStatus, number> = {
  missing: 0,
  rejected: 1,
  to_translate: 2,
  received: 3,
  translated: 4,
  validated: 5,
};

const RECEIVED_STATUSES = new Set<DocumentChecklistStatus>([
  "received",
  "to_translate",
  "translated",
  "validated",
]);

function sortActionableFirst(items: ChecklistDocumentItem[]): ChecklistDocumentItem[] {
  return [...items].sort((a, b) => STATUS_ACTION_ORDER[a.status] - STATUS_ACTION_ORDER[b.status]);
}

export function ChecklistProgressSummary({ items }: { items: ChecklistDocumentItem[] }) {
  const t = useTranslations("documents.originGroups");
  const required = items.filter((i) => i.isRequired);
  if (required.length === 0) return null;
  const receivedCount = required.filter((i) => RECEIVED_STATUSES.has(i.status)).length;
  const rejectedCount = required.filter((i) => i.status === "rejected").length;
  return (
    <p className="text-sm font-medium text-foreground tabular-nums">
      {rejectedCount > 0
        ? t("summaryWithFixes", { received: receivedCount, total: required.length, toFix: rejectedCount })
        : t("summaryReceived", { received: receivedCount, total: required.length })}
    </p>
  );
}

interface OriginBucket {
  key: "base" | "country" | "manual" | "noLonger";
  title: string;
  hint: string;
  icon: typeof Globe2;
  items: ChecklistDocumentItem[];
  defaultCollapsed: boolean;
}

function buildOriginBuckets(
  items: ChecklistDocumentItem[],
  countryLabel: string,
  levelLabel: string,
  t: ReturnType<typeof useTranslations>,
): OriginBucket[] {
  const base: ChecklistDocumentItem[] = [];
  const country: ChecklistDocumentItem[] = [];
  const manual: ChecklistDocumentItem[] = [];
  const noLonger: ChecklistDocumentItem[] = [];

  for (const item of items) {
    if (!item.isRequired && item.origin !== "manual") {
      noLonger.push(item);
    } else if (item.origin === "base") {
      base.push(item);
    } else if (item.origin === "country_level") {
      country.push(item);
    } else {
      manual.push(item);
    }
  }

  const all: OriginBucket[] = [
    { key: "base", title: t("baseTitle"), hint: t("baseHint"), icon: FolderPlus, items: sortActionableFirst(base), defaultCollapsed: false },
    { key: "country", title: t("countryTitle", { country: countryLabel, level: levelLabel }), hint: t("countryHint"), icon: Globe2, items: sortActionableFirst(country), defaultCollapsed: false },
    { key: "manual", title: t("manualTitle"), hint: t("manualHint"), icon: UserPlus, items: sortActionableFirst(manual), defaultCollapsed: false },
    { key: "noLonger", title: t("noLongerTitle"), hint: t("noLongerHint"), icon: History, items: sortActionableFirst(noLonger), defaultCollapsed: true },
  ];
  return all.filter((b) => b.items.length > 0);
}

function OriginGroupSection({
  bucket,
  rowProps,
}: {
  bucket: OriginBucket;
  rowProps: (item: ChecklistDocumentItem) => DocumentRowProps;
}) {
  const tChecklist = useTranslations("documents.checklist");
  const id = React.useId();
  const [collapsed, setCollapsed] = React.useState(bucket.defaultCollapsed);
  const Icon = bucket.icon;

  return (
    <section aria-labelledby={id} className="border-t border-border">
      <div className={cn("flex items-center justify-between gap-3 bg-surface-subtle px-4 py-3 sm:px-6", !collapsed && "border-b border-border")}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-control border border-border bg-surface text-muted-foreground">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 id={id} className="text-sm font-semibold text-foreground">
              {bucket.title} <span className="font-normal tabular-nums text-muted-foreground">({bucket.items.length})</span>
            </h4>
            <p className="text-xs text-muted-foreground">{bucket.hint}</p>
          </div>
        </div>
        {bucket.defaultCollapsed ? (
          <Button type="button" variant="ghost" size="sm" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
            {collapsed ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronUp className="size-3.5" aria-hidden="true" />}
            <span>{tChecklist(collapsed ? "showValidated" : "hideValidated", { count: bucket.items.length })}</span>
          </Button>
        ) : null}
      </div>
      {!collapsed ? (
        <ul className="divide-y divide-border">
          {bucket.items.map((item) => <DocumentRow key={item.id} {...rowProps(item)} />)}
        </ul>
      ) : null}
    </section>
  );
}

export function ChecklistOriginGroups({
  items,
  countryLabel,
  levelLabel,
  rowProps,
}: {
  items: ChecklistDocumentItem[];
  countryLabel: string;
  levelLabel: string;
  rowProps: (item: ChecklistDocumentItem) => DocumentRowProps;
}) {
  const t = useTranslations("documents.originGroups");
  const buckets = buildOriginBuckets(items, countryLabel, levelLabel, t);
  return buckets.map((bucket) => <OriginGroupSection key={bucket.key} bucket={bucket} rowProps={rowProps} />);
}
