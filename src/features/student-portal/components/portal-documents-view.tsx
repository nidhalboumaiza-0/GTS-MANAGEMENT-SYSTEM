"use client";

import * as React from "react";
import { Award, BookOpen, Briefcase, ChevronDown, ChevronUp, Cpu, FileText, FolderOpen, GraduationCap, Stamp, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TONE_FILL } from "@/components/ui/tone";
import { cn } from "@/lib/utils";
import type { z } from "zod";
import { DOCUMENT_CATEGORY_ORDER, categorizeDocumentCode, type DocumentCategory } from "../document-categories";
import { dedupePortalDocuments, normalizePortalFileKind, type DocFileKind, type MergedPortalDocument } from "../dedupe-documents";
import type { portalDocumentsResponseSchema } from "../schemas";
import { PortalDocRow, STATUS_META, STATUS_ORDER, bucketOf, normalizeDocFileKind, type StatusBucket } from "./portal-doc-row";

type DocsPayload = z.infer<typeof portalDocumentsResponseSchema>;
type FileKindFilter = "all" | DocFileKind;

function CategoryIcon({ category }: { category: DocumentCategory }) {
  if (category === "personal") return <User className="size-4 shrink-0" aria-hidden="true" />;
  if (category === "baccalaureate") return <BookOpen className="size-4 shrink-0" aria-hidden="true" />;
  if (category === "licence") return <GraduationCap className="size-4 shrink-0" aria-hidden="true" />;
  if (category === "engineering") return <Cpu className="size-4 shrink-0" aria-hidden="true" />;
  if (category === "master") return <Award className="size-4 shrink-0" aria-hidden="true" />;
  if (category === "academic") return <Briefcase className="size-4 shrink-0" aria-hidden="true" />;
  if (category === "visa") return <Stamp className="size-4 shrink-0" aria-hidden="true" />;
  return <FolderOpen className="size-4 shrink-0" aria-hidden="true" />;
}

function StatusFilterBar({ docs, active, onChange }: { docs: MergedPortalDocument[]; active: StatusBucket | null; onChange: (next: StatusBucket | null) => void }) {
  const t = useTranslations("portal.documents");
  const counts = STATUS_ORDER.map((k) => ({ key: k, count: docs.filter((d) => bucketOf(d.status) === k).length })).filter((s) => s.count > 0);
  if (counts.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {counts.map(({ key, count }) => {
        const { tone, icon: Icon, labelKey } = STATUS_META[key];
        const selected = active === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(selected ? null : key)}
            className={cn(
              "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              TONE_FILL[tone],
              selected ? "ring-2 ring-ring" : "hover:opacity-85",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t(labelKey)}</span>
            <span className="font-semibold tabular-nums">{count}</span>
          </button>
        );
      })}
    </div>
  );
}

function FileKindFilterBar({ docs, uniqueTotal, active, onChange }: { docs: DocsPayload["documents"]; uniqueTotal: number; active: FileKindFilter; onChange: (next: FileKindFilter) => void }) {
  const tKind = useTranslations("portal.documents.fileKinds");
  const kinds = (["application", "visa", "scholarship"] as const)
    .map((k) => ({ key: k, count: docs.filter((d) => normalizeDocFileKind(d.fileKind) === k).length }))
    .filter((k) => k.count > 0);
  if (kinds.length <= 1) return null;

  const tabs: { key: FileKindFilter; label: string; count: number }[] = [
    { key: "all", label: tKind("all"), count: uniqueTotal },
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

function CategorySection({ category, items, allowFiles, showKindBadge }: { category: DocumentCategory; items: MergedPortalDocument[]; allowFiles: boolean; showKindBadge: boolean }) {
  const t = useTranslations("portal.documents");
  const [collapsed, setCollapsed] = React.useState(false);
  const rejectedCount = items.filter((d) => d.status === "rejected").length;
  const validatedCount = items.filter((d) => d.status === "validated").length;
  const sorted = [...items].sort((a, b) => STATUS_ORDER.indexOf(bucketOf(a.status)) - STATUS_ORDER.indexOf(bucketOf(b.status)));

  return (
    <section className="border-t border-border first:border-t-0">
      <div className={cn("flex items-center justify-between gap-3 bg-surface-subtle px-4 py-3 sm:px-6", !collapsed && "border-b border-border")}>
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-control border border-primary-border bg-primary-subtle text-primary">
            <CategoryIcon category={category} />
          </span>
          <h2 className="text-sm font-semibold text-foreground">
            {t(`categories.${category}`)} <span className="font-normal tabular-nums text-muted-foreground">({items.length})</span>
          </h2>
          {rejectedCount > 0 ? <Badge tone="danger" className="tabular-nums">{t("rejectedShort", { count: rejectedCount })}</Badge> : null}
          {validatedCount > 0 ? <Badge tone="success" className="tabular-nums">{t("validatedRatio", { validated: validatedCount, total: items.length })}</Badge> : null}
        </div>
        {items.length >= 2 ? (
          <Button type="button" variant="ghost" size="sm" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
            <span className="hidden text-xs sm:inline">{t(collapsed ? "show" : "hide")}</span>
            {collapsed ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronUp className="size-4" aria-hidden="true" />}
          </Button>
        ) : null}
      </div>
      {!collapsed ? (
        <ul className="divide-y divide-border">
          {sorted.map((doc, idx) => <PortalDocRow key={`${doc.id}-${idx}`} doc={doc} allowFiles={allowFiles} showKindBadge={showKindBadge} fileKinds={doc.fileKinds} />)}
        </ul>
      ) : null}
    </section>
  );
}

export function PortalDocumentsView({ data }: { data: DocsPayload }) {
  const t = useTranslations("portal.documents");
  const [kindFilter, setKindFilter] = React.useState<FileKindFilter>("all");
  const [statusFilter, setStatusFilter] = React.useState<StatusBucket | null>(null);
  const kindCount = new Set(data.documents.map((d) => normalizeDocFileKind(d.fileKind))).size;
  const uniqueAll = React.useMemo(() => dedupePortalDocuments(data.documents), [data.documents]);
  const byKind: MergedPortalDocument[] = kindFilter === "all"
    ? uniqueAll
    : data.documents
        .filter((d) => normalizePortalFileKind(d.fileKind) === kindFilter)
        .map((d) => ({ ...d, fileKinds: [normalizePortalFileKind(d.fileKind)] }));
  const visibleDocs = statusFilter ? byKind.filter((d) => bucketOf(d.status) === statusFilter) : byKind;
  const validatedCount = byKind.filter((d) => d.status === "validated").length;
  const sections = DOCUMENT_CATEGORY_ORDER
    .map((cat) => ({ category: cat, items: visibleDocs.filter((d) => categorizeDocumentCode(d.code) === cat) }))
    .filter((sec) => sec.items.length > 0);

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
            <ProgressBar value={validatedCount} max={byKind.length} label={t("status.validated")} tone={validatedCount === byKind.length && byKind.length > 0 ? "success" : "primary"} />
            <StatusFilterBar docs={byKind} active={statusFilter} onChange={setStatusFilter} />
            <FileKindFilterBar docs={data.documents} uniqueTotal={uniqueAll.length} active={kindFilter} onChange={(next) => { setKindFilter(next); setStatusFilter(null); }} />
          </div>
          {sections.length === 0 ? (
            <div className="border-t border-border px-6 py-8 text-center text-sm text-muted-foreground">{t("emptyFiltered")}</div>
          ) : (
            sections.map((s) => <CategorySection key={s.category} category={s.category} items={s.items} allowFiles={data.allowFiles} showKindBadge={kindFilter === "all" && kindCount > 1} />)
          )}
        </Card>
      )}
    </div>
  );
}
