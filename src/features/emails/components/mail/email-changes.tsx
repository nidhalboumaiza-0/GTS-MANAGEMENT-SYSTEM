"use client";

import * as React from "react";
import { FolderSync, RotateCcw, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { undoEmailAiChangeAction } from "../../ai/actions";
import type { EmailAiChangeItem } from "../../types";
import { AiMarker } from "./ai-marker";
import { PaneSection } from "@/components/ui/pane-section";
import { useChangeSentence } from "./use-change-sentence";

function ChangeAuthor({ change }: { change: EmailAiChangeItem }) {
  const t = useTranslations("emails.changes");
  if (change.appliedBy === "ai") return <AiMarker label={t("byAi")} />;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
      <User className="size-3 shrink-0" aria-hidden="true" />
      <span>{t("byStaff")}</span>
    </span>
  );
}

/** What this email changed in the student's file, each line with its own undo. */
export function EmailChanges({ changes, canEdit }: { changes: EmailAiChangeItem[]; canEdit: boolean }) {
  const t = useTranslations("emails");
  const locale = useLocale();
  const { toast } = useToast();
  const describe = useChangeSentence();
  const [undoingId, setUndoingId] = React.useState<string | null>(null);
  if (changes.length === 0) return null;

  async function handleUndo(changeId: string) {
    setUndoingId(changeId);
    const res = await undoEmailAiChangeAction({ changeId, locale }).catch(() => ({ errorKey: "actionFailed" }));
    setUndoingId(null);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else toast({ title: t("aiUndo.success"), tone: "success" });
  }

  return (
    <PaneSection icon={FolderSync} title={t("pane.changesTitle")}>
      <ul className="divide-y divide-border">
        {changes.map((change) => (
          <li key={change.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1 basis-60 space-y-1">
              <p dir="auto" className={cn("max-w-prose text-sm break-words text-foreground", change.undoneAt && "text-muted-foreground line-through")}>
                {describe(change)}
              </p>
              <ChangeAuthor change={change} />
            </div>
            {change.undoneAt ? (
              <span className="text-xs font-medium text-muted-foreground">{t("aiUndo.undone")}</span>
            ) : canEdit ? (
              <Button type="button" size="sm" variant="outline" disabled={undoingId === change.id} onClick={() => handleUndo(change.id)}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{t("aiUndo.button")}</span>
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </PaneSection>
  );
}
