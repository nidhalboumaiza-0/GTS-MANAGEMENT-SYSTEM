"use client";

import { ExternalLink } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { UniversityDetail } from "../types";

export function ReferenceVerificationBanner({ detail }: { detail: UniversityDetail }) {
  const t = useTranslations("universities.detail");
  const format = useFormatter();

  return (
    <div role="status" className="flex flex-col gap-2 rounded-card border border-warning-border bg-warning-bg p-3.5 text-xs text-warning-fg sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <p className="font-semibold">{t("referenceWarningTitle")}</p>
        <p>
          {t("sourceMeta", {
            source: detail.source ?? t("manualSource"),
            date: detail.lastCheckedAt
              ? format.dateTime(new Date(detail.lastCheckedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" })
              : t("notSpecified"),
          })}
        </p>
      </div>
      {detail.websiteUrl ? (
        <Button asChild variant="outline" size="sm" className="shrink-0 bg-surface text-foreground">
          <a href={detail.websiteUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
            <span>{t("confirmOfficialSite")}</span>
          </a>
        </Button>
      ) : null}
    </div>
  );
}
