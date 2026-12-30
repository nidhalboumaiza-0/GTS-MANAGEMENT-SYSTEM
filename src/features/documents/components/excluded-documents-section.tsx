"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, EyeOff, RotateCcw } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { setStudentDocumentExcludedAction } from "../override-actions";
import type { ChecklistDocumentItem } from "../types";

function ExcludedRow({
  item,
  canEdit,
  busy,
  onRestore,
}: {
  item: ChecklistDocumentItem;
  canEdit: boolean;
  busy: boolean;
  onRestore: () => void;
}) {
  const t = useTranslations("documents");
  const format = useFormatter();
  const when = item.excludedAt
    ? format.dateTime(new Date(item.excludedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" })
    : null;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium text-muted-foreground line-through">
          {item.yearLabel ? `${item.documentName} (${item.yearLabel})` : item.documentName}
        </p>
        {item.excludedReason ? <p className="text-xs text-foreground">{t("excluded.reason", { reason: item.excludedReason })}</p> : null}
        {when ? <p className="text-xs text-muted-foreground">{t("excluded.meta", { name: item.excludedByName ?? "—", date: when })}</p> : null}
      </div>
      {canEdit ? (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onRestore}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>{t("actions.restore")}</span>
        </Button>
      ) : null}
    </li>
  );
}

export function ExcludedDocumentsSection({ items, canEdit }: { items: ChecklistDocumentItem[]; canEdit: boolean }) {
  const t = useTranslations("documents");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [expanded, setExpanded] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const headingId = React.useId();

  if (items.length === 0) return null;

  async function handleRestore(itemId: string) {
    setBusyId(itemId);
    const res = await setStudentDocumentExcludedAction({ studentDocumentId: itemId, excluded: false, locale });
    setBusyId(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.restoredTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <section aria-labelledby={headingId} className="border-t border-border">
      <div className={cn("flex items-center justify-between gap-3 bg-surface-subtle px-4 py-3 sm:px-6", expanded && "border-b border-border")}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-control border border-border bg-muted text-muted-foreground">
            <EyeOff className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 id={headingId} className="text-sm font-semibold text-foreground">
              {t("excluded.title")} <span className="font-normal tabular-nums text-muted-foreground">({items.length})</span>
            </h4>
            <p className="text-xs text-muted-foreground">{t("excluded.hint")}</p>
          </div>
        </div>
        <Button type="button" variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
          <span>{t(expanded ? "checklist.hideValidated" : "checklist.showValidated", { count: items.length })}</span>
        </Button>
      </div>
      {expanded ? (
        <ul className="divide-y divide-border">
          {items.map((item) => <ExcludedRow key={item.id} item={item} canEdit={canEdit} busy={busyId === item.id} onRestore={() => void handleRestore(item.id)} />)}
        </ul>
      ) : null}
    </section>
  );
}
