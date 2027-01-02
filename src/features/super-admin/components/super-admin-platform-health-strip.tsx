"use client";

import { BookOpen, Sparkles, UploadCloud } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { SuperAdminAiSummary, SuperAdminCatalogSummary, SuperAdminUploadsSummary } from "../types";

function UploadsCard({ uploads }: { uploads: SuperAdminUploadsSummary }) {
  const t = useTranslations("superAdmin.health");
  const format = useFormatter();
  const max = Math.max(uploads.totalFiles, 1);

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-muted-foreground">{t("uploadsTitle")}</p>
            <p className="text-xl font-semibold tabular-nums text-foreground">{format.number(uploads.totalFiles)}</p>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-primary-subtle text-primary">
            <UploadCloud className="size-4" aria-hidden="true" />
          </span>
        </div>
        <ProgressBar
          value={uploads.studentUploads}
          max={max}
          label={t("studentUploadShare")}
          tone="primary"
        />
        <p className="text-xs tabular-nums text-muted-foreground">
          {t("uploadsBreakdown", { student: uploads.studentUploads, staff: uploads.staffUploads })}
        </p>
      </CardContent>
    </Card>
  );
}

function CatalogCard({ catalog }: { catalog: SuperAdminCatalogSummary }) {
  const t = useTranslations("superAdmin.health");
  const format = useFormatter();
  const total = catalog.universitiesCount + catalog.trainingCentresCount + catalog.scholarshipsCount + catalog.visaRulesCount;

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-muted-foreground">{t("catalogTitle")}</p>
            <p className="text-xl font-semibold tabular-nums text-foreground">{format.number(total)}</p>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-success-bg text-success-fg">
            <BookOpen className="size-4" aria-hidden="true" />
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-border pt-2.5 text-center sm:grid-cols-4">
          <div>
            <p className="text-sm font-semibold tabular-nums text-foreground">{format.number(catalog.universitiesCount)}</p>
            <p className="truncate text-xs text-muted-foreground">{t("universities")}</p>
          </div>
          <div>
            <p className="text-sm font-semibold tabular-nums text-foreground">{format.number(catalog.trainingCentresCount)}</p>
            <p className="truncate text-xs text-muted-foreground">{t("trainingCentres")}</p>
          </div>
          <div>
            <p className="text-sm font-semibold tabular-nums text-foreground">{format.number(catalog.scholarshipsCount)}</p>
            <p className="truncate text-xs text-muted-foreground">{t("scholarships")}</p>
          </div>
          <div>
            <p className="text-sm font-semibold tabular-nums text-foreground">{format.number(catalog.visaRulesCount)}</p>
            <p className="truncate text-xs text-muted-foreground">{t("visaRules")}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function AiCard({ ai }: { ai: SuperAdminAiSummary }) {
  const t = useTranslations("superAdmin.health");
  const format = useFormatter();
  const totalTokens = ai.inputTokens + ai.outputTokens;
  const formattedCost = format.number(ai.costUsd, { style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 4 });

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-muted-foreground">{t("aiTitle")}</p>
            <p className="text-xl font-semibold tabular-nums text-foreground">{format.number(ai.calls)}</p>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-warning-bg text-warning-fg">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
          <span className="tabular-nums text-muted-foreground">{t("tokensCount", { count: format.number(totalTokens) })}</span>
          <span className="font-semibold tabular-nums text-foreground" dir="ltr">{formattedCost}</span>
        </div>
      </CardContent>
    </Card>
  );
}

export function SuperAdminPlatformHealthStrip({
  uploads,
  catalog,
  ai,
}: {
  uploads: SuperAdminUploadsSummary;
  catalog: SuperAdminCatalogSummary;
  ai: SuperAdminAiSummary;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3 sm:gap-4">
      <UploadsCard uploads={uploads} />
      <CatalogCard catalog={catalog} />
      <AiCard ai={ai} />
    </div>
  );
}
