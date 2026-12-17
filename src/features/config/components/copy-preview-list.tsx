"use client";

import { ArrowRight, MinusCircle, PlusCircle, RefreshCw, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { CountryLabel } from "@/components/ui/country-flag";
import type { AppLocale } from "@/i18n/routing";
import { getConfigLocalizedName, type CopyTargetPreview } from "../types";

function PreviewDiffList({
  preview,
  locale,
}: {
  preview: CopyTargetPreview;
  locale: AppLocale;
}) {
  const t = useTranslations("config");
  if (!preview.hasChanges) {
    return <p className="text-xs text-muted-foreground">{t("copy.preview.noChanges")}</p>;
  }
  return (
    <ul className="space-y-1 text-xs">
      {preview.added.map((item) => (
        <li key={`add-${item.documentType.id}`} className="flex items-center gap-1.5 text-success-fg">
          <PlusCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {t("copy.preview.addedDoc", { name: getConfigLocalizedName(item.documentType, locale) })}
            {item.needsTranslation ? ` (${t("copy.preview.withTranslation")})` : ""}
          </span>
        </li>
      ))}
      {preview.removed.map((item) => (
        <li key={`rem-${item.documentType.id}`} className="flex items-center gap-1.5 text-danger-fg">
          <MinusCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("copy.preview.removedDoc", { name: getConfigLocalizedName(item.documentType, locale) })}</span>
        </li>
      ))}
      {preview.translationChanges.map((item) => (
        <li key={`tr-${item.documentType.id}`} className="flex items-center gap-1.5 text-warning-fg">
          <RefreshCw className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{getConfigLocalizedName(item.documentType, locale)}: {item.previousNeedsTranslation ? t("copy.preview.yes") : t("copy.preview.no")}</span>
          <ArrowRight className="size-3 shrink-0 rtl:rotate-180" aria-hidden="true" />
          <span>{item.needsTranslation ? t("copy.preview.yes") : t("copy.preview.no")}</span>
        </li>
      ))}
    </ul>
  );
}

function TargetPreviewCard({ preview, locale }: { preview: CopyTargetPreview; locale: AppLocale }) {
  const t = useTranslations("config");
  return (
    <div className="space-y-2 rounded-control border border-border bg-surface p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <CountryLabel code={preview.country.code} name={getConfigLocalizedName(preview.country, locale)} size="sm" />
          <span aria-hidden="true">·</span>
          <span>{getConfigLocalizedName(preview.level, locale)}</span>
        </div>
        <Badge tone={preview.openStudentsCount > 0 ? "warning" : "info"}>
          <Users className="size-3.5" aria-hidden="true" />
          <span>{t("copy.preview.openFiles", { count: preview.openStudentsCount })}</span>
        </Badge>
      </div>
      <PreviewDiffList preview={preview} locale={locale} />
    </div>
  );
}

export function CopyPreviewList({ previews }: { previews: CopyTargetPreview[] }) {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const totalOpen = previews.reduce((sum, p) => sum + p.openStudentsCount, 0);

  if (previews.length === 0) {
    return (
      <p className="rounded-control border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
        {t("copy.preview.selectTargetsHint")}
      </p>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-foreground">
        <span>{t("copy.preview.title", { count: previews.length })}</span>
        <span className="text-muted-foreground">{t("copy.preview.totalOpenFiles", { count: totalOpen })}</span>
      </div>
      <div className="max-h-56 space-y-2 overflow-y-auto pe-1">
        {previews.map((p) => <TargetPreviewCard key={`${p.country.id}:${p.level.id}`} preview={p} locale={locale} />)}
      </div>
    </div>
  );
}
