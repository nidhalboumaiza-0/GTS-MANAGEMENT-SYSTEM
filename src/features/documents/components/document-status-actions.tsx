"use client";

import { CheckCircle2, Languages, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { getAllowedStatusActions } from "../schemas";
import type { ChecklistDocumentItem, ChecklistTargetStatus } from "../types";

export function DocumentStatusActions({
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
      {allowed.canReject ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy}
          className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
          onClick={() => onRequestReject(item)}
        >
          <XCircle className="size-3.5" aria-hidden="true" />
          <span>{t("actions.reject")}</span>
        </Button>
      ) : null}
      {allowed.canMarkToTranslate ? (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onChangeStatus(item.id, "to_translate")}>
          <Languages className="size-3.5" aria-hidden="true" />
          <span>{t("actions.needsTranslation")}</span>
        </Button>
      ) : null}
      {allowed.canValidate ? (
        <Button type="button" size="sm" disabled={busy} onClick={() => onChangeStatus(item.id, "validated")}>
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          <span>{t("actions.validate")}</span>
        </Button>
      ) : null}
    </>
  );
}
