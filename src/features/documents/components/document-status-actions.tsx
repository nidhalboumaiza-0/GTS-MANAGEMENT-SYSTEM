"use client";

import { CheckCircle2, Languages, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { getAllowedStatusActions } from "../schemas";
import type { ChecklistDocumentItem, ChecklistTargetStatus } from "../types";

function StatusActionButtons({
  item,
  busy,
  onChangeStatus,
  onRequestReject,
}: {
  item: ChecklistDocumentItem;
  busy: boolean;
  onChangeStatus: (
    studentDocumentId: string,
    targetStatus: Exclude<ChecklistTargetStatus, "rejected">,
  ) => void;
  onRequestReject: (item: ChecklistDocumentItem) => void;
}) {
  const t = useTranslations("documents");
  const allowed = getAllowedStatusActions(item);

  return (
    <>
      {allowed.canValidate ? (
        <Button type="button" size="sm" disabled={busy} onClick={() => onChangeStatus(item.id, "validated")}>
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          <span>{t("actions.validate")}</span>
        </Button>
      ) : null}
      {allowed.canMarkToTranslate ? (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onChangeStatus(item.id, "to_translate")}>
          <Languages className="size-3.5" aria-hidden="true" />
          <span>{t("actions.needsTranslation")}</span>
        </Button>
      ) : null}
      {allowed.canReject ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          className="border-danger-border text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
          onClick={() => onRequestReject(item)}
        >
          <XCircle className="size-3.5" aria-hidden="true" />
          <span>{t("actions.reject")}</span>
        </Button>
      ) : null}
    </>
  );
}

export function DocumentStatusActions({
  item,
  canEdit,
  busy,
  onChangeStatus,
  onRequestReject,
}: {
  item: ChecklistDocumentItem;
  canEdit: boolean;
  busy: boolean;
  onChangeStatus: (
    studentDocumentId: string,
    targetStatus: Exclude<ChecklistTargetStatus, "rejected">,
  ) => void;
  onRequestReject: (item: ChecklistDocumentItem) => void;
}) {
  const t = useTranslations("documents");
  if (!canEdit) return null;

  const allowed = getAllowedStatusActions(item);
  const hasAny =
    allowed.canValidate ||
    allowed.canMarkToTranslate ||
    allowed.canReject ||
    allowed.missingTranslationToValidate;
  if (!hasAny) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusActionButtons
        item={item}
        busy={busy}
        onChangeStatus={onChangeStatus}
        onRequestReject={onRequestReject}
      />
      {allowed.missingTranslationToValidate ? (
        <span className="text-xs text-muted-foreground">
          {t("hints.translationRequiredBeforeValidate")}
        </span>
      ) : null}
    </div>
  );
}
