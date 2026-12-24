"use client";

import * as React from "react";
import { AlertTriangle, Award, ExternalLink, Flag } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { Link } from "@/i18n/navigation";
import type { ScholarshipCatalogItem } from "../types";
import { OutdatedInfoReportDialog } from "./outdated-info-report-dialog";
import { useProviderLabel } from "./use-provider-label";

function ScholarshipMetaGrid({ item }: { item: ScholarshipCatalogItem }) {
  const t = useTranslations("visaScholarships");
  const rows = [
    { label: t("fields.amount"), val: item.amountText, ltr: true },
    { label: t("fields.deadline"), val: item.deadlineText, ltr: true },
    { label: t("fields.fields"), val: item.fields, ltr: true },
    { label: t("fields.levels"), val: item.levels.length > 0 ? item.levels.join(", ") : null, ltr: false },
  ].filter((r) => Boolean(r.val));

  if (rows.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {rows.map((r) => (
        <div key={r.label}>
          <span className="font-semibold text-muted-foreground">{r.label}: </span>
          <span dir={r.ltr ? "ltr" : undefined}>{r.val}</span>
        </div>
      ))}
    </div>
  );
}

function ScholarshipCardHeader({ item, pendingSuggestions, onReport }: { item: ScholarshipCatalogItem; pendingSuggestions: number; onReport: () => void }) {
  const t = useTranslations("visaScholarships");
  const providerLabel = useProviderLabel();
  const format = useFormatter();

  return (
    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">{item.name}</CardTitle>
          {item.isMesrs ? <Badge tone="info">MESRS</Badge> : null}
          {item.provider ? <Badge tone="neutral">{providerLabel(item.provider)}</Badge> : null}
          {item.countryCode && item.countryName ? <CountryLabel code={item.countryCode} name={item.countryName} size="sm" /> : null}
          {pendingSuggestions > 0 ? (
            <Link href="/catalog/updates">
              <Badge tone="warning">{t("fields.pendingUpdatesBadge", { count: pendingSuggestions })}</Badge>
            </Link>
          ) : null}
        </div>
        {item.lastCheckedAt ? (
          <p className="text-xs text-muted-foreground">
            {t("fields.lastChecked", {
              date: format.dateTime(new Date(item.lastCheckedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" }),
            })}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {item.url ? (
          <Button asChild variant="outline" size="sm">
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span>{t("actions.officialPage")}</span>
            </a>
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="sm" onClick={onReport}>
          <Flag className="size-3.5" aria-hidden="true" />
          <span>{t("actions.reportOutdated")}</span>
        </Button>
      </div>
    </CardHeader>
  );
}

function ScholarshipSourcesFooter({ urls }: { urls: string[] }) {
  const t = useTranslations("visaScholarships");
  if (urls.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border pt-2 text-xs">
      <span className="font-semibold text-muted-foreground">{t("fields.sources")}:</span>
      {urls.map((url) => (
        <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
          <ExternalLink className="size-3" aria-hidden="true" />
          <span className="max-w-xs truncate">{url}</span>
        </a>
      ))}
    </div>
  );
}

function ScholarshipCard({ item, pendingSuggestions, onReport }: { item: ScholarshipCatalogItem; pendingSuggestions: number; onReport: () => void }) {
  const t = useTranslations("visaScholarships");
  const docs = item.rawRequiredDocuments;
  return (
    <Card>
      <ScholarshipCardHeader item={item} pendingSuggestions={pendingSuggestions} onReport={onReport} />
      <CardContent className="space-y-3 text-sm">
        <ScholarshipMetaGrid item={item} />
        {item.eligibilityForTunisians ? <p dir="ltr" className="text-xs text-muted-foreground">{item.eligibilityForTunisians}</p> : null}
        {item.howToApply ? <p dir="ltr" className="whitespace-pre-wrap text-xs text-foreground">{item.howToApply}</p> : null}
        <div className="border-t border-border pt-2.5">
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("fields.requiredDocuments")}</h4>
          {docs.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("scholarships.noSpecificDocs")}</p>
          ) : (
            <ul dir="ltr" className="list-disc space-y-1 ps-5 text-xs text-foreground">
              {docs.map((d, i) => <li key={`${item.id}-d-${i}`}>{d.name}</li>)}
            </ul>
          )}
        </div>
        <ScholarshipSourcesFooter urls={item.sourceUrls} />
      </CardContent>
    </Card>
  );
}

export function ExplorerScholarshipsPanel({
  scholarships,
  pendingSuggestionCounts,
}: {
  scholarships: ScholarshipCatalogItem[];
  pendingSuggestionCounts?: Record<string, number>;
}) {
  const t = useTranslations("visaScholarships");
  const [reportTarget, setReportTarget] = React.useState<{ kind: "visa" | "scholarship"; id: string; label: string } | null>(null);

  return (
    <div className="space-y-4">
      <div role="status" className="flex items-start gap-2.5 rounded-card border border-warning-border bg-warning-bg p-3.5 text-sm text-warning-fg">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{t("warningOfficialSite")}</span>
      </div>
      {scholarships.length === 0 ? (
        <EmptyState icon={<Award className="size-5" aria-hidden="true" />} title={t("scholarships.emptyTitle")} description={t("scholarships.emptyDescription")} />
      ) : (
        <div className="space-y-4">
          {scholarships.map((item) => (
            <ScholarshipCard key={item.id} item={item} pendingSuggestions={pendingSuggestionCounts?.[item.id] ?? 0} onReport={() => setReportTarget({ kind: "scholarship", id: item.id, label: item.name })} />
          ))}
        </div>
      )}
      <OutdatedInfoReportDialog target={reportTarget} onOpenChange={(o) => { if (!o) setReportTarget(null); }} />
    </div>
  );
}
