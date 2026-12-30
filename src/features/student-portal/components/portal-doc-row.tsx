"use client";

import { AlertCircle, CheckCircle2, Clock, FileCheck2, FileDown, FileWarning, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { z } from "zod";
import type { portalDocumentsResponseSchema } from "../schemas";
import { PortalDocUploadButton } from "./portal-doc-upload-button";

export type PortalDocItem = z.infer<typeof portalDocumentsResponseSchema>["documents"][number];
export type StatusBucket = "rejected" | "in_progress" | "missing" | "validated";

export const STATUS_ORDER: readonly StatusBucket[] = ["rejected", "in_progress", "missing", "validated"];

export const STATUS_META = {
  rejected: { tone: "danger" as const, icon: FileWarning, labelKey: "status.rejected" as const },
  in_progress: { tone: "info" as const, icon: Clock, labelKey: "groupInProgress" as const },
  missing: { tone: "warning" as const, icon: FileWarning, labelKey: "status.missing" as const },
  validated: { tone: "success" as const, icon: CheckCircle2, labelKey: "status.validated" as const },
};

export function bucketOf(status: string): StatusBucket {
  if (status === "rejected") return "rejected";
  if (status === "missing") return "missing";
  if (status === "validated") return "validated";
  return "in_progress";
}

export function normalizeDocFileKind(fileKind: string): "application" | "visa" | "scholarship" {
  if (fileKind === "visa") return "visa";
  if (fileKind === "scholarship") return "scholarship";
  return "application";
}

function pickLocaleName(locale: string, fr: string, en: string, ar: string) {
  return locale === "ar" ? ar : locale === "en" ? en : fr;
}

function DocStatusIcon({ status }: { status: string }) {
  if (status === "validated") return <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />;
  if (status === "rejected") return <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />;
  if (status === "to_translate") return <Languages className="size-3.5 shrink-0" aria-hidden="true" />;
  if (status === "translated") return <FileCheck2 className="size-3.5 shrink-0" aria-hidden="true" />;
  if (status === "received") return <Clock className="size-3.5 shrink-0" aria-hidden="true" />;
  return <FileWarning className="size-3.5 shrink-0" aria-hidden="true" />;
}

export function PortalDocRow({ doc, allowFiles, showKindBadge }: { doc: PortalDocItem; allowFiles: boolean; showKindBadge: boolean }) {
  const t = useTranslations("portal.documents");
  const locale = useLocale();
  const { tone } = STATUS_META[bucketOf(doc.status)];
  const label = pickLocaleName(locale, doc.nameFr, doc.nameEn, doc.nameAr);

  return (
    <li className="space-y-2 px-4 py-3 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0 text-sm font-medium text-foreground">{doc.yearLabel ? `${label} (${doc.yearLabel})` : label}</p>
        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          {showKindBadge ? <Badge tone="neutral">{t(`fileKinds.${normalizeDocFileKind(doc.fileKind)}`)}</Badge> : null}
          {doc.needsTranslation ? (
            <Badge tone="neutral" className="gap-1"><Languages className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("translationNeeded")}</span></Badge>
          ) : null}
          <Badge tone={tone} className="gap-1"><DocStatusIcon status={doc.status} /><span>{t(`status.${doc.status}`)}</span></Badge>
          {allowFiles && doc.files.length > 0 ? doc.files.map((f) => (
            <Button key={f.id} asChild variant="outline" size="sm" className="min-h-touch sm:min-h-control-sm">
              <a href={`/api/portal/files/${f.id}`} target="_blank" rel="noopener noreferrer">
                <FileDown className="size-3.5" aria-hidden="true" /><span className="max-w-36 truncate">{f.originalName || t("openFile")}</span>
              </a>
            </Button>
          )) : null}
          {doc.files.some((f) => f.uploadedByStudent) ? (
            <Badge tone="info">{t("upload.sentByYou")}</Badge>
          ) : null}
          {doc.canUpload ? (
            <PortalDocUploadButton
              documentId={doc.id}
              documentLabel={doc.yearLabel ? `${label} (${doc.yearLabel})` : label}
              isResubmit={doc.status === "rejected"}
            />
          ) : null}
        </div>
      </div>
      {doc.rejectionReason ? (
        <p className="flex max-w-prose items-start gap-2 rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg sm:text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span dir="auto">{doc.rejectionReason}</span>
        </p>
      ) : null}
    </li>
  );
}
