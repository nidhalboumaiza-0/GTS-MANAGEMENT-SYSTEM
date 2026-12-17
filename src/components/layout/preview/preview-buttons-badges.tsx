"use client";

import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  DocumentStatusBadge,
  FileStatusBadge,
  type DocumentStatus,
  type FileStatus,
} from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const DOCUMENT_STATUSES: DocumentStatus[] = [
  "missing",
  "received",
  "to_translate",
  "translated",
  "validated",
  "rejected",
];

const FILE_STATUSES: FileStatus[] = ["open", "completed", "archived"];

export function PreviewButtonsCard() {
  const t = useTranslations("preview");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("sections.buttons")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button type="button">{t("labels.primary")}</Button>
        <Button type="button" variant="secondary">
          {t("labels.secondary")}
        </Button>
        <Button type="button" variant="outline">
          {t("labels.outline")}
        </Button>
        <Button type="button" variant="ghost">
          {t("labels.ghost")}
        </Button>
        <Button type="button" variant="destructive">
          {t("labels.destructive")}
        </Button>
        <Button type="button" disabled>
          {t("labels.disabled")}
        </Button>
      </CardContent>
    </Card>
  );
}

export function PreviewBadgesCard() {
  const t = useTranslations("preview");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("sections.badges")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {DOCUMENT_STATUSES.map((status) => (
            <DocumentStatusBadge key={status} status={status} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {FILE_STATUSES.map((status) => (
            <FileStatusBadge key={status} status={status} />
          ))}
          <Badge tone="warning">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("labels.toastWarningTitle")}</span>
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
