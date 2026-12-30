"use client";

import { CheckCircle2, Clock, FileText, FileWarning } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { z } from "zod";
import type { portalDocumentsResponseSchema } from "../schemas";

type DocsPayload = z.infer<typeof portalDocumentsResponseSchema>;
type DocItem = DocsPayload["documents"][number];

const pickLocaleName = (locale: string, fr: string, en: string, ar: string) =>
  locale === "ar" ? ar : locale === "en" ? en : fr;

function statusMeta(status: string) {
  if (status === "validated") return { tone: "success" as const, icon: CheckCircle2 };
  if (status === "rejected") return { tone: "danger" as const, icon: FileWarning };
  if (status === "missing") return { tone: "warning" as const, icon: FileWarning };
  return { tone: "info" as const, icon: Clock };
}

function PortalDocRow({ doc, allowFiles }: { doc: DocItem; allowFiles: boolean }) {
  const t = useTranslations("portal.documents");
  const locale = useLocale();
  const { tone, icon: Icon } = statusMeta(doc.status);
  const label = pickLocaleName(locale, doc.nameFr, doc.nameEn, doc.nameAr);
  return (
    <li className="space-y-2 p-4 sm:p-5">
      <div className="space-y-1">
        <p className="text-base font-medium text-foreground">{doc.yearLabel ? `${label} (${doc.yearLabel})` : label}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={tone} className="gap-1"><Icon className="size-3.5 shrink-0" aria-hidden="true" /><span>{t(`status.${doc.status}`)}</span></Badge>
          {doc.needsTranslation ? <Badge tone="neutral">{t("translationNeeded")}</Badge> : null}
        </div>
      </div>
      {doc.rejectionReason ? <p className="rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-fg">{doc.rejectionReason}</p> : null}
      {allowFiles && doc.files.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {doc.files.map((f) => (
            <Button key={f.id} asChild variant="outline" size="sm" className="min-h-touch sm:min-h-0">
              <a href={`/api/portal/files/${f.id}`} target="_blank" rel="noopener noreferrer">{f.originalName || t("openFile")}</a>
            </Button>
          ))}
        </div>
      ) : null}
    </li>
  );
}

export function PortalDocumentsView({ data }: { data: DocsPayload }) {
  const t = useTranslations("portal.documents");
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-base text-muted-foreground">{t("subtitle")}</p>
      </div>
      {data.documents.length === 0 ? (
        <EmptyState icon={<FileText className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <Card><CardContent className="p-0"><ul className="divide-y divide-border">{data.documents.map((doc, idx) => <PortalDocRow key={`${doc.fileKind}-${doc.code}-${idx}`} doc={doc} allowFiles={data.allowFiles} />)}</ul></CardContent></Card>
      )}
    </div>
  );
}
