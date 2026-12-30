"use client";

import * as React from "react";
import { AlertTriangle, ArrowLeft, ExternalLink, Flag } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { Link } from "@/i18n/navigation";
import type { VisaGuideItem } from "../types";
import { OutdatedInfoReportDialog } from "./outdated-info-report-dialog";

function GuideInfoBlock({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</h4>
      <p dir="ltr" className="whitespace-pre-wrap text-sm text-foreground">{value}</p>
    </div>
  );
}

function VisaDocumentsSection({ guide }: { guide: VisaGuideItem }) {
  const t = useTranslations("visaScholarships");
  const docs = guide.rawRequiredDocuments;
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("fields.requiredDocuments")} ({docs.length})
      </h4>
      {guide.docsSourceVisaTypeName ? (
        <p className="text-xs text-muted-foreground">{t("visaGuide.sameDocsAs", { target: guide.docsSourceVisaTypeName })}</p>
      ) : null}
      {docs.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("scholarships.noSpecificDocs")}</p>
      ) : (
        <ul dir="ltr" className="list-disc space-y-1.5 ps-5 text-sm text-foreground">
          {docs.map((doc, idx) => (
            <li key={`${guide.id}-doc-${idx}`}>
              <span className="font-medium">{doc.name}</span>
              {doc.translationRequired ? ` (${t("fields.translationRequired")})` : ""}
              {doc.details ? <p className="text-xs text-muted-foreground">{doc.details}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VisaGuideHeader({ guide, pendingSuggestions, onReport }: { guide: VisaGuideItem; pendingSuggestions: number; onReport: () => void }) {
  const t = useTranslations("visaScholarships");
  const format = useFormatter();
  const typeLabel = t(`visaTypes.${guide.visaType}`, { defaultValue: guide.visaType });

  return (
    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>{guide.visaName || typeLabel}</CardTitle>
          <Badge tone="info">{typeLabel}</Badge>
          {pendingSuggestions > 0 ? (
            <Link href="/catalog/updates">
              <Badge tone="warning">{t("fields.pendingUpdatesBadge", { count: pendingSuggestions })}</Badge>
            </Link>
          ) : null}
        </div>
        {guide.lastCheckedAt ? (
          <p className="text-xs text-muted-foreground">
            {t("fields.lastChecked", {
              date: format.dateTime(new Date(guide.lastCheckedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" }),
            })}
          </p>
        ) : null}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onReport}>
        <Flag className="size-3.5" aria-hidden="true" />
        <span>{t("actions.reportOutdated")}</span>
      </Button>
    </CardHeader>
  );
}

function VisaGuideCard({ guide, pendingSuggestions, onReport }: { guide: VisaGuideItem; pendingSuggestions: number; onReport: () => void }) {
  const t = useTranslations("visaScholarships");
  return (
    <Card>
      <VisaGuideHeader guide={guide} pendingSuggestions={pendingSuggestions} onReport={onReport} />
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <GuideInfoBlock label={t("fields.financialRequirement")} value={guide.financialRequirement} />
          <GuideInfoBlock label={t("fields.visaFee")} value={guide.visaFee} />
          <GuideInfoBlock label={t("fields.otherFees")} value={guide.otherFees} />
          <GuideInfoBlock label={t("fields.processingTime")} value={guide.processingTime} />
          <GuideInfoBlock label={t("fields.whereToApply")} value={guide.whereToApply} />
          <GuideInfoBlock label={t("fields.howToApply")} value={guide.howToApply} />
        </div>
        <GuideInfoBlock label={t("fields.afterArrival")} value={guide.afterArrival} />
        <GuideInfoBlock label={t("fields.notes")} value={guide.notes} />
        <VisaDocumentsSection guide={guide} />
        {guide.sourceUrls.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3 text-xs">
            <span className="font-semibold text-muted-foreground">{t("fields.sources")}:</span>
            {guide.sourceUrls.map((url) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                <ExternalLink className="size-3" aria-hidden="true" />
                <span className="max-w-xs truncate">{url}</span>
              </a>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function MissingLanguageCourseCard() {
  const t = useTranslations("visaScholarships");
  return (
    <Card className="border-dashed bg-surface-subtle">
      <CardHeader className="py-4">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">{t("visaTypes.language_course")}</CardTitle>
          <Badge tone="neutral">{t("visaGuide.notSpecified")}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{t("visaGuide.languageCourseNotSpecifiedDesc")}</p>
      </CardHeader>
    </Card>
  );
}

export function ExplorerVisaView({
  country,
  guides,
  pendingSuggestionCounts,
}: {
  country: { id: string; code: string; name: string };
  guides: VisaGuideItem[];
  pendingSuggestionCounts?: Record<string, number>;
}) {
  const t = useTranslations("visaScholarships");
  const [reportTarget, setReportTarget] = React.useState<{ kind: "visa" | "scholarship"; id: string; label: string } | null>(null);
  const missingLang = !guides.some((g) => g.visaType === "language_course");

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/universities/country/${country.code}`}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t("visaGuide.backToCountry", { country: country.name })}</span>
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            <CountryLabel code={country.code} name={country.name} size="md" />
          </h1>
          <Badge tone="neutral">{t("visaGuide.title")}</Badge>
        </div>
      </div>

      <div role="status" className="flex items-start gap-2.5 rounded-card border border-warning-border bg-warning-bg p-3.5 text-sm text-warning-fg">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{t("warningOfficialSite")}</span>
      </div>

      {guides.length === 0 ? (
        <EmptyState title={t("visaGuide.emptyTitle")} description={t("visaGuide.emptyDescription")} />
      ) : (
        <div className="space-y-4">
          {guides.map((g) => (
            <VisaGuideCard key={g.id} guide={g} pendingSuggestions={pendingSuggestionCounts?.[g.id] ?? 0} onReport={() => setReportTarget({ kind: "visa", id: g.id, label: `${country.name} — ${g.visaName ?? g.visaType}` })} />
          ))}
          {missingLang ? <MissingLanguageCourseCard /> : null}
        </div>
      )}

      <OutdatedInfoReportDialog target={reportTarget} onOpenChange={(o) => { if (!o) setReportTarget(null); }} />
    </div>
  );
}
