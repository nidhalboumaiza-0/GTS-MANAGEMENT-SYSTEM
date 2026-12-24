"use client";

import * as React from "react";
import { Paperclip } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { AiAttachmentAuditMetaClient } from "../types";

const KNOWN_REASON_KEYS = new Set([
  "sensitive_filename",
  "not_decision_document",
  "too_large",
  "unsupported_mime",
  "max_count",
  "body_sufficient",
  "restricted_email",
  "empty_or_unavailable",
  "fetch_error",
]);

export function normalizeSkipReason(reason: string): string {
  return KNOWN_REASON_KEYS.has(reason) ? reason : "other";
}

export function SkippedAttachmentsBadge({
  meta,
}: {
  meta?: AiAttachmentAuditMetaClient | null;
}) {
  const t = useTranslations("emails.skippedAttachments");
  const skipped = meta?.skipped ?? [];
  if (skipped.length === 0) return null;

  const uniqueReasons = [...new Set(skipped.map((s) => normalizeSkipReason(s.reason)))];
  const reasonSummary = uniqueReasons.map((key) => t(`reasons.${key}`)).join(", ");

  return (
    <Badge
      tone="warning"
      title={skipped.map((s) => `${s.name} — ${t(`reasons.${normalizeSkipReason(s.reason)}`)}`).join("\n")}
      className="max-w-full whitespace-normal text-start"
    >
      <Paperclip className="size-3 shrink-0" aria-hidden="true" />
      <span>
        {t("badge", { count: skipped.length })} ({reasonSummary})
      </span>
    </Badge>
  );
}
