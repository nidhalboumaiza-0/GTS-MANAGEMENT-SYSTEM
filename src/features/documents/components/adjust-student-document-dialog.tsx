"use client";

import * as React from "react";
import { EyeOff, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { deleteManualStudentDocumentAction, setStudentDocumentExcludedAction, updateStudentDocumentSettingsAction } from "../override-actions";
import type { ChecklistDocumentItem } from "../types";

interface AdjustStudentDocumentDialogProps {
  item: ChecklistDocumentItem | null;
  onClose: () => void;
}

function ExcludeReasonBlock(p: { reason: string; busy: boolean; onReasonChange: (v: string) => void; onCancel: () => void; onConfirm: () => void }) {
  const t = useTranslations("documents.dialogs.adjust");
  return (
    <div className="space-y-3 rounded-control border border-warning-border bg-warning-bg p-3">
      <FormField id="exclude-reason-input" label={t("excludeReasonLabel")}>
        <Input id="exclude-reason-input" value={p.reason} onChange={(e) => p.onReasonChange(e.target.value)} placeholder={t("excludeReasonPlaceholder")} maxLength={500} required />
      </FormField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={p.onCancel}>{t("excludeCancel")}</Button>
        <Button type="button" variant="outline" size="sm" disabled={p.busy || !p.reason.trim()} onClick={p.onConfirm}><EyeOff className="size-3.5" aria-hidden="true" /><span>{t("excludeConfirm")}</span></Button>
      </div>
    </div>
  );
}

function useAdjustHandlers(item: ChecklistDocumentItem, onClose: () => void) {
  const t = useTranslations("documents");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  const finish = (ok: boolean, errorKey: string | undefined, toastKey: string) => {
    setBusy(false);
    if (!ok) return toast({ title: t(`errors.${errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t(toastKey), tone: "success" });
    onClose();
    router.refresh();
  };

  return {
    busy,
    save: async (isRequired: boolean, needsTranslation: boolean, note: string) => {
      setBusy(true);
      const res = await updateStudentDocumentSettingsAction({ studentDocumentId: item.id, isRequired, needsTranslation, note: note.trim() || undefined, locale });
      finish(Boolean(res.ok), res.errorKey, "toasts.settingsSavedTitle");
    },
    exclude: async (reason: string) => {
      if (!reason.trim()) return;
      setBusy(true);
      const res = await setStudentDocumentExcludedAction({ studentDocumentId: item.id, excluded: true, reason: reason.trim(), locale });
      finish(Boolean(res.ok), res.errorKey, "toasts.excludedTitle");
    },
    removeLine: async () => {
      setBusy(true);
      const res = await deleteManualStudentDocumentAction({ studentDocumentId: item.id, locale });
      finish(Boolean(res.ok), res.errorKey, "toasts.lineRemovedTitle");
    },
  };
}

function AdjustForm({ item, onClose }: { item: ChecklistDocumentItem; onClose: () => void }) {
  const t = useTranslations("documents");
  const handlers = useAdjustHandlers(item, onClose);
  const [isRequired, setIsRequired] = React.useState(item.isRequired);
  const [needsTranslation, setNeedsTranslation] = React.useState(item.needsTranslation);
  const [note, setNote] = React.useState(item.note ?? "");
  const [excluding, setExcluding] = React.useState(false);
  const [excludeReason, setExcludeReason] = React.useState("");
  const canDeleteLine = item.files.length === 0 && (item.origin === "manual" || !item.isRequired);

  return (
    <form onSubmit={(e) => { e.preventDefault(); void handlers.save(isRequired, needsTranslation, note); }} className="space-y-4">
      <div className="flex flex-wrap gap-4 text-sm text-foreground">
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 sm:min-h-0"><input type="checkbox" checked={isRequired} onChange={(e) => setIsRequired(e.target.checked)} className="size-4 accent-primary" /><span>{t("dialogs.addManual.requiredLabel")}</span></label>
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 sm:min-h-0"><input type="checkbox" checked={needsTranslation} onChange={(e) => setNeedsTranslation(e.target.checked)} className="size-4 accent-primary" /><span>{t("dialogs.addManual.translationLabel")}</span></label>
      </div>
      <FormField id="adjust-doc-note" label={t("dialogs.addManual.noteLabel")}><Input id="adjust-doc-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("dialogs.addManual.notePlaceholder")} maxLength={500} /></FormField>
      {excluding ? (
        <ExcludeReasonBlock reason={excludeReason} busy={handlers.busy} onReasonChange={setExcludeReason} onCancel={() => setExcluding(false)} onConfirm={() => void handlers.exclude(excludeReason)} />
      ) : (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button type="button" variant="outline" size="sm" onClick={() => setExcluding(true)}><EyeOff className="size-3.5" aria-hidden="true" /><span>{t("actions.markNotAsked")}</span></Button>
          {canDeleteLine ? <Button type="button" variant="ghost" size="sm" className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg" disabled={handlers.busy} onClick={() => void handlers.removeLine()}><Trash2 className="size-3.5" aria-hidden="true" /><span>{t("actions.removeLine")}</span></Button> : null}
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{t("actions.cancel")}</Button>
        <Button type="submit" disabled={handlers.busy}>{t("actions.save")}</Button>
      </DialogFooter>
    </form>
  );
}

export function AdjustStudentDocumentDialog({ item, onClose }: AdjustStudentDocumentDialogProps) {
  const t = useTranslations("documents.dialogs.adjust");
  return (
    <Dialog open={item !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("title", { name: item?.documentName ?? "" })}</DialogTitle><DialogDescription>{t("description")}</DialogDescription></DialogHeader>
        {item ? <AdjustForm key={item.id} item={item} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}
