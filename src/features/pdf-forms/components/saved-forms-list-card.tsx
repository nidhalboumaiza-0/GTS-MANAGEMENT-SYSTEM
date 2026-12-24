"use client";

import * as React from "react";
import { Download, ExternalLink, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { deleteSavedStudentFormAction } from "../actions";

export interface SavedFormRow { id: string; form_name: string; storage_path: string; created_at: string; }

function SavedFormItemRow({ sf, canEdit, onDelete }: { sf: SavedFormRow; canEdit: boolean; onDelete: () => void }) {
  const t = useTranslations("pdfForms.workspace");
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-subtle px-3 py-2 text-sm">
      <span dir="auto" className="min-w-0 truncate font-medium text-foreground">{sf.form_name}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button asChild size="sm" variant="outline"><a href={`/api/pdf-forms/saved/${sf.id}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-3.5" aria-hidden="true" /><span>{t("openSaved")}</span></a></Button>
        <Button asChild size="sm" variant="outline"><a href={`/api/pdf-forms/saved/${sf.id}?download=1`}><Download className="size-3.5" aria-hidden="true" /><span>{t("downloadSaved")}</span></a></Button>
        {canEdit ? <Button type="button" size="sm" variant="ghost" aria-label={t("deleteSaved")} onClick={onDelete}><Trash2 className="size-3.5 text-danger" aria-hidden="true" /></Button> : null}
      </div>
    </div>
  );
}

export function SavedFormsListCard(p: { canEdit: boolean; savedForms: SavedFormRow[]; locale: AppLocale; onDeleted: () => void }) {
  const t = useTranslations("pdfForms.workspace");
  const { toast } = useToast();
  const [target, setTarget] = React.useState<SavedFormRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  if (p.savedForms.length === 0) return null;

  async function confirmDelete() {
    if (!target) return;
    setDeleting(true);
    const res = await deleteSavedStudentFormAction({ formId: target.id, locale: p.locale });
    setDeleting(false);
    if (res.errorKey) return toast({ title: t("deleteSavedError"), tone: "danger" });
    toast({ title: t("deleteSavedToast"), tone: "success" });
    setTarget(null); p.onDeleted();
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("savedFormsTitle")}</CardTitle></CardHeader>
      <CardContent className="space-y-2">{p.savedForms.map((sf) => <SavedFormItemRow key={sf.id} sf={sf} canEdit={p.canEdit} onDelete={() => setTarget(sf)} />)}</CardContent>
      <ConfirmDialog open={Boolean(target)} onOpenChange={(open) => { if (!open) setTarget(null); }} title={t("confirmDeleteTitle")} description={t("confirmDeleteDescription", { name: target?.form_name ?? "" })} pending={deleting} onConfirm={confirmDelete} />
    </Card>
  );
}
