"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Clock, FileDown, FileText, FileWarning, Languages } from "lucide-react";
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
type GroupKey = "rejected" | "missing" | "in_progress" | "validated";

const GROUP_META = {
  rejected: { tone: "danger" as const, icon: FileWarning },
  missing: { tone: "warning" as const, icon: FileWarning },
  in_progress: { tone: "info" as const, icon: Clock },
  validated: { tone: "success" as const, icon: CheckCircle2 },
};

const pickLocaleName = (locale: string, fr: string, en: string, ar: string) =>
  locale === "ar" ? ar : locale === "en" ? en : fr;

function bucketOf(status: string): GroupKey {
  if (status === "rejected") return "rejected";
  if (status === "missing") return "missing";
  if (status === "validated") return "validated";
  return "in_progress";
}

function PortalDocRow({ doc, allowFiles }: { doc: DocItem; allowFiles: boolean }) {
  const t = useTranslations("portal.documents");
  const locale = useLocale();
  const key = bucketOf(doc.status);
  const { tone, icon: Icon } = GROUP_META[key];
  const label = pickLocaleName(locale, doc.nameFr, doc.nameEn, doc.nameAr);

  return (
    <li className="space-y-2.5 px-4 py-3.5 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-foreground sm:text-base">{doc.yearLabel ? `${label} (${doc.yearLabel})` : label}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={tone} className="gap-1"><Icon className="size-3.5 shrink-0" aria-hidden="true" /><span>{t(`status.${doc.status}`)}</span></Badge>
            {doc.needsTranslation ? <Badge tone="neutral" className="gap-1"><Languages className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("translationNeeded")}</span></Badge> : null}
          </div>
        </div>
        {allowFiles && doc.files.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {doc.files.map((f) => (
              <Button key={f.id} asChild variant="outline" size="sm" className="min-h-touch sm:min-h-control-sm">
                <a href={`/api/portal/files/${f.id}`} target="_blank" rel="noopener noreferrer">
                  <FileDown className="size-3.5" aria-hidden="true" />
                  <span className="max-w-44 truncate">{f.originalName || t("openFile")}</span>
                </a>
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      {doc.rejectionReason ? (
        <p className="flex max-w-prose items-start gap-2 rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg sm:text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{doc.rejectionReason}</span>
        </p>
      ) : null}
    </li>
  );
}

function DocGroupSection({ groupKey, items, allowFiles }: { groupKey: GroupKey; items: DocItem[]; allowFiles: boolean }) {
  const t = useTranslations("portal.documents");
  const [collapsed, setCollapsed] = React.useState(false);
  const { tone, icon: Icon } = GROUP_META[groupKey];
  const labelKey = groupKey === "in_progress" ? "status.received" : groupKey === "rejected" ? "status.rejected" : groupKey === "missing" ? "status.missing" : "status.validated";
  const canToggle = groupKey === "validated" && items.length >= 2;

  return (
    <section className="border-t border-border first:border-t-0">
      <div className={cn("flex items-center justify-between gap-3 bg-surface-subtle px-4 py-3 sm:px-6", !collapsed && "border-b border-border")}>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-control border", TONE_FILL[tone])}><Icon className="size-4" aria-hidden="true" /></span>
          <h2 className="text-sm font-semibold text-foreground">{t(labelKey)} <span className="font-normal tabular-nums text-muted-foreground">({items.length})</span></h2>
        </div>
        {canToggle ? (
          <Button type="button" variant="ghost" size="sm" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
            {collapsed ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronUp className="size-4" aria-hidden="true" />}
          </Button>
        ) : null}
      </div>
      {!collapsed ? <ul className="divide-y divide-border">{items.map((doc, idx) => <PortalDocRow key={`${doc.fileKind}-${doc.code}-${idx}`} doc={doc} allowFiles={allowFiles} />)}</ul> : null}
    </section>
  );
}

export function PortalDocumentsView({ data }: { data: DocsPayload }) {
  const t = useTranslations("portal.documents");
  const groups = (["rejected", "missing", "in_progress", "validated"] as const).map((k) => ({ key: k, items: data.documents.filter((d) => bucketOf(d.status) === k) })).filter((g) => g.items.length > 0);
  const validatedCount = data.documents.filter((d) => d.status === "validated").length;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      {data.documents.length === 0 ? (
        <EmptyState icon={<FileText className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <Card className="overflow-hidden">
          <div className="space-y-3 px-4 py-5 sm:px-6">
            <ProgressBar value={validatedCount} max={data.documents.length} label={t("status.validated")} tone={validatedCount === data.documents.length ? "success" : "primary"} />
            <div className="flex flex-wrap gap-1.5">
              {groups.map((g) => {
                const { tone, icon: Icon } = GROUP_META[g.key];
                const lk = g.key === "in_progress" ? "status.received" : `status.${g.key}`;
                return (
                  <span key={g.key} className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", TONE_FILL[tone])}>
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{t(lk)}</span>
                    <span className="font-semibold tabular-nums">{g.items.length}</span>
                  </span>
                );
              })}
            </div>
          </div>
          {groups.map((g) => <DocGroupSection key={g.key} groupKey={g.key} items={g.items} allowFiles={data.allowFiles} />)}
        </Card>
      )}
    </div>
  );
}
