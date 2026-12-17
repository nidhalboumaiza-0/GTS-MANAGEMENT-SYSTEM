"use client";

import { FileText, Languages } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge, DocumentStatusBadge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { StudentChecklistItem } from "../types";

function ChecklistItemRow({ item }: { item: StudentChecklistItem }) {
  const t = useTranslations("students");
  return (
    <li className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-foreground">{item.documentName}</span>
        {!item.isRequired ? <Badge tone="neutral">{t("detail.checklist.optional")}</Badge> : null}
        {item.needsTranslation ? (
          <Badge tone="info">
            <Languages className="size-3.5" aria-hidden="true" />
            <span>{t("detail.checklist.translationNeeded")}</span>
          </Badge>
        ) : null}
      </div>
      <DocumentStatusBadge status={item.status} />
    </li>
  );
}

export function StudentChecklistSummary({
  checklist,
  requiredCount,
  validatedCount,
}: {
  checklist: StudentChecklistItem[];
  requiredCount: number;
  validatedCount: number;
}) {
  const t = useTranslations("students");
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle>{t("detail.checklist.title")}</CardTitle>
            <CardDescription>{t("detail.checklist.module8Hint")}</CardDescription>
          </div>
          <span className="text-sm font-semibold text-foreground tabular-nums">{validatedCount}/{requiredCount}</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <ProgressBar value={validatedCount} max={Math.max(requiredCount, 1)} tone={requiredCount > 0 && validatedCount === requiredCount ? "success" : "primary"} label={t("detail.checklist.progressLabel")} />
        {checklist.length === 0 ? (
          <EmptyState icon={<FileText className="size-5" aria-hidden="true" />} title={t("detail.checklist.emptyTitle")} description={t("detail.checklist.emptyDescription")} />
        ) : (
          <ul className="divide-y divide-border">
            {checklist.map((item) => <ChecklistItemRow key={item.id} item={item} />)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
