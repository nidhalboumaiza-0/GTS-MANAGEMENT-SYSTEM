"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Clock, FileCheck2, FileDown, FileText, FileWarning, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TONE_FILL } from "@/components/ui/tone";
import { cn } from "@/lib/utils";
import type { z } from "zod";
import type { portalDocumentsResponseSchema } from "../schemas";

type DocsPayload = z.infer<typeof portalDocumentsResponseSchema>;
type DocItem = DocsPayload["documents"][number];
type GroupKey = "rejected" | "in_progress" | "missing" | "validated";
type FileKindFilter = "all" | "application" | "visa" | "scholarship";

const GROUP_ORDER: GroupKey[] = ["rejected", "in_progress", "missing", "validated"];

const GROUP_META = {
  rejected: { tone: "danger" as const, icon: FileWarning, labelKey: "status.rejected" as const },
  in_progress: { tone: "info" as const, icon: Clock, labelKey: "groupInProgress" as const },
  missing: { tone: "warning" as const, icon: FileWarning, labelKey: "status.missing" as const },
  validated: { tone: "success" as const, icon: CheckCircle2, labelKey: "status.validated" as const },
};

const pickLocaleName = (locale: string, fr: string, en: string, ar: string) =>
  locale === "ar" ? ar : locale === "en" ? en : fr;

function bucketOf(status: string): GroupKey {
  if (status === "rejected") return "rejected";
  if (status === "missing") return "missing";
  if (status === "validated") return "validated";
  return "in_progress";
}

function DocStatusIcon({ status }: { status: string }) {
  if (status === "validated") return <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />;
  if (status === "rejected") return <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />;
  if (status === "to_translate") return <Languages className="size-3.5 shrink-0" aria-hidden="true" />;
  if (status === "translated") return <FileCheck2 className="size-3.5 shrink-0" aria-hidden="true" />;
  if (status === "received") return <Clock className="size-3.5 shrink-0" aria-hidden="true" />;
  return <FileWarning className="size-3.5 shrink-0" aria-hidden="true" />;
}

function normalizeKind(fileKind: string): Exclude<FileKindFilter, "all"> {
  if (fileKind === "visa") return "visa";
  if (fileKind === "scholarship") return "scholarship";
  return "application";
}

function FileKindFilterBar({
  docs,
  active,
  onChange,
}: {
  docs: DocItem[];
  active: FileKindFilter;
  onChange: (next: FileKindFilter) => void;
}) {
  const tKind = useTranslations("portal.documents.fileKinds");
  const kinds = (["application", "visa", "scholarship"] as const)
    .map((k) => ({ key: k, count: docs.filter((d) => normalizeKind(d.fileKind) === k).length }))
    .filter((k) => k.count > 0);
  if (kinds.length <= 1) return null;

  const tabs: { key: FileKindFilter; label: string; count: number }[] = [
    { key: "all", label: tKind("all"), count: docs.length },
    ...kinds.map((k) => ({ key: k.key, label: tKind(k.key), count: k.count })),
  ];

  return (
    <div role="tablist" aria-label={tKind("filterLabel")} className="flex flex-wrap gap-1.5">
      {tabs.map((tab) => {
        const selected = active === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.key)}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected ? "border-primary-border bg-primary-subtle text-primary" : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground",
            )}
          >
            <span>{tab.label}</span>
            <span className="tabular-nums opacity-80">{tab.count}</span>
          </button>
        );
      })}
    </div>
  );
}

function PortalDocRow({ doc, allowFiles, showKindBadge }: { doc: DocItem; allowFiles: boolean; showKindBadge: boolean }) {
  const t = useTranslations("portal.documents");
  const locale = useLocale();
  const key = bucketOf(doc.status);
  const { tone } = GROUP_META[key];
  const label = pickLocaleName(locale, doc.nameFr, doc.nameEn, doc.nameAr);

  return (
    <li className="space-y-2 px-4 py-3 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{doc.yearLabel ? `${label} (${doc.yearLabel})` : label}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          {showKindBadge ? <Badge tone="neutral">{t(`fileKinds.${normalizeKind(doc.fileKind)}`)}</Badge> : null}
          {doc.needsTranslation ? (
            <Badge tone="neutral" className="gap-1">
              <Languages className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{t("translationNeeded")}</span>
            </Badge>
          ) : null}
          <Badge tone={tone} className="gap-1">
            <DocStatusIcon status={doc.status} />
            <span>{t(`status.${doc.status}`)}</span>
          </Badge>
          {allowFiles && doc.files.length > 0 ? doc.files.map((f) => (
            <Button key={f.id} asChild variant="outline" size="sm" className="min-h-touch sm:min-h-control-sm">
              <a href={`/api/portal/files/${f.id}`} target="_blank" rel="noopener noreferrer">
                <FileDown className="size-3.5" aria-hidden="true" />
                <span className="max-w-36 truncate">{f.originalName || t("openFile")}</span>
              </a>
            </Button>
          )) : null}
        </div>
      </div>
      {doc.rejectionReason ? (
        <p className="flex max-w-prose items-start gap-2 rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg sm:text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span dir="auto">{doc.rejectionReason}</span>
        </p>
      ) : null}
    </li>
  );
}

function DocGroupSection({ groupKey, items, allowFiles, showKindBadge }: { groupKey: GroupKey; items: DocItem[]; allowFiles: boolean; showKindBadge: boolean }) {
  const t = useTranslations("portal.documents");
  const [collapsed, setCollapsed] = React.useState(false);
  const { tone, icon: Icon, labelKey } = GROUP_META[groupKey];
  const canToggle = items.length >= 2;

  return (
    <section className="border-t border-border first:border-t-0">
      <div className={cn("flex items-center justify-between gap-3 bg-surface-subtle px-4 py-2.5 sm:px-6", !collapsed && "border-b border-border")}>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-control border", TONE_FILL[tone])}>
            <Icon className="size-3.5" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold text-foreground">
            {t(labelKey)} <span className="font-normal tabular-nums text-muted-foreground">({items.length})</span>
          </h2>
        </div>
        {canToggle ? (
          <Button type="button" variant="ghost" size="sm" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
            <span className="hidden text-xs sm:inline">{t(collapsed ? "show" : "hide")}</span>
            {collapsed ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronUp className="size-4" aria-hidden="true" />}
          </Button>
        ) : null}
      </div>
      {!collapsed ? (
        <ul className="divide-y divide-border">
          {items.map((doc, idx) => <PortalDocRow key={`${doc.fileKind}-${doc.code}-${idx}`} doc={doc} allowFiles={allowFiles} showKindBadge={showKindBadge} />)}
        </ul>
      ) : null}
    </section>
  );
}

export function PortalDocumentsView({ data }: { data: DocsPayload }) {
  const t = useTranslations("portal.documents");
  const [filter, setFilter] = React.useState<FileKindFilter>("all");
  const kindCount = new Set(data.documents.map((d) => normalizeKind(d.fileKind))).size;
  const visibleDocs = filter === "all" ? data.documents : data.documents.filter((d) => normalizeKind(d.fileKind) === filter);
  const groups = GROUP_ORDER.map((k) => ({ key: k, items: visibleDocs.filter((d) => bucketOf(d.status) === k) })).filter((g) => g.items.length > 0);
  const validatedCount = visibleDocs.filter((d) => d.status === "validated").length;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      {data.documents.length === 0 ? (
        <EmptyState icon={<FileText className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <Card className="overflow-hidden">
          <div className="space-y-3 px-4 py-4 sm:px-6 sm:py-5">
            <ProgressBar value={validatedCount} max={visibleDocs.length} label={t("status.validated")} tone={validatedCount === visibleDocs.length && visibleDocs.length > 0 ? "success" : "primary"} />
            <div className="flex flex-wrap gap-1.5">
              {groups.map((g) => {
                const { tone, icon: Icon, labelKey } = GROUP_META[g.key];
                return (
                  <span key={g.key} className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", TONE_FILL[tone])}>
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{t(labelKey)}</span>
                    <span className="font-semibold tabular-nums">{g.items.length}</span>
                  </span>
                );
              })}
            </div>
            <FileKindFilterBar docs={data.documents} active={filter} onChange={setFilter} />
          </div>
          {groups.map((g) => <DocGroupSection key={g.key} groupKey={g.key} items={g.items} allowFiles={data.allowFiles} showKindBadge={filter === "all" && kindCount > 1} />)}
        </Card>
      )}
    </div>
  );
}
