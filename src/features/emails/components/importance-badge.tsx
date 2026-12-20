"use client";

import * as React from "react";
import { AlertTriangle, Flag, Minus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

function toneForImportance(score: number): "danger" | "warning" | "info" | "neutral" {
  if (score >= 5) return "danger";
  if (score === 4) return "warning";
  if (score === 3) return "info";
  return "neutral";
}

export function ImportanceBadge({
  score,
  reason,
}: {
  score?: number | null;
  reason?: string | null;
}) {
  const t = useTranslations("emails.importance");
  if (!score || score < 1 || score > 5) return null;

  const Icon = score >= 4 ? AlertTriangle : score === 3 ? Flag : Minus;
  const label = t("badge", { score });
  return (
    <Badge
      tone={toneForImportance(score)}
      title={reason ?? label}
      className="shrink-0 whitespace-nowrap"
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
  );
}
