"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { addManualStudentDocumentAction, createInlineDocumentTypeAction } from "../override-actions";
import type { DocumentTypeOption } from "../types";

interface AddStudentDocumentDialogProps {
  open: boolean;
  studentFileId: string;
  documentTypes: DocumentTypeOption[];
  isAdmin: boolean;
  onOpenChange: (open: boolean) => void;
}

function InlineTypeInputs(p: {
  nameFr: string; nameEn: string; nameAr: string;
  onePerYear: boolean; isSensitive: boolean;
  onFr: (v: string) => void; onEn: (v: string) => void; onAr: (v: string) => void;
  onYearly: (v: boolean) => void; onSensitive: (v: boolean) => void;
}) {
  const t = useTranslations("documents.dialogs.addManual");
  return (
    <>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <FormField id="inline-dt-fr" label={t("inlineNameFr")}><Input id="inline-dt-fr" value={p.nameFr} onChange={(e) => p.onFr(e.target.value)} placeholder={t("inlineNameFrPlaceholder")} maxLength={120} /></FormField>
        <FormField id="inline-dt-en" label={t("inlineNameEn")}><Input id="inline-dt-en" value={p.nameEn} onChange={(e) => p.onEn(e.target.value)} placeholder={t("inlineNameEnPlaceholder")} maxLength={120} /></FormField>
        <FormField id="inline-dt-ar" label={t("inlineNameAr")}><Input id="inline-dt-ar" dir="rtl" value={p.nameAr} onChange={(e) => p.onAr(e.target.value)} placeholder={t("inlineNameArPlaceholder")} maxLength={120} /></FormField>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-foreground">
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 sm:min-h-0"><input type="checkbox" checked={p.onePerYear} onChange={(e) => p.onYearly(e.target.checked)} className="size-4 accent-primary" /><span>{t("inlineOnePerYear")}</span></label>
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 sm:min-h-0"><input type="checkbox" checked={p.isSensitive} onChange={(e) => p.onSensitive(e.target.checked)} className="size-4 accent-primary" /><span>{t("inlineSensitive")}</span></label>
      </div>
    </>
  );
}

function InlineTypeCreator(p: { locale: AppLocale; onCreated: (created: DocumentTypeOption) => void; onCancel: () => void }) {
  const t = useTranslations("documents.dialogs.addManual");
  const tErr = useTranslations("documents.errors");
  const { toast } = useToast();
  const [nameFr, setNameFr] = React.useState("");
  const [nameEn, setNameEn] = React.useState("");
  const [nameAr, setNameAr] = React.useState("");
  const [onePerYear, setOnePerYear] = React.useState(false);
  const [isSensitive, setIsSensitive] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  async function handleCreate() {
    if (!nameFr.trim() || !nameEn.trim() || !nameAr.trim()) return;
    setSaving(true);
    const res = await createInlineDocumentTypeAction({ nameFr: nameFr.trim(), nameEn: nameEn.trim(), nameAr: nameAr.trim(), onePerYear, isSensitive, locale: p.locale });
    setSaving(false);
    if (!res.ok || !res.documentTypeId) return toast({ title: tErr(res.errorKey ?? "actionFailed"), tone: "danger" });
    const label = p.locale === "fr" ? nameFr.trim() : p.locale === "ar" ? nameAr.trim() : nameEn.trim();
    p.onCreated({ id: res.documentTypeId, code: res.documentTypeId, name: label, onePerYear, isSensitive });
  }

  return (
    <div className="space-y-3 rounded-control border border-border bg-surface-subtle p-3">
      <p className="text-xs font-semibold text-foreground">{t("inlineTypeTitle")}</p>
      <InlineTypeInputs nameFr={nameFr} nameEn={nameEn} nameAr={nameAr} onePerYear={onePerYear} isSensitive={isSensitive} onFr={setNameFr} onEn={setNameEn} onAr={setNameAr} onYearly={setOnePerYear} onSensitive={setIsSensitive} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={p.onCancel}>{t("inlineCancel")}</Button>
        <Button type="button" size="sm" disabled={saving || !nameFr.trim() || !nameEn.trim() || !nameAr.trim()} onClick={() => void handleCreate()}>{t("inlineCreate")}</Button>
      </div>
    </div>
  );
}

function ManualDocFlags(p: { isRequired: boolean; needsTranslation: boolean; onRequired: (v: boolean) => void; onTrans: (v: boolean) => void }) {
  const t = useTranslations("documents.dialogs.addManual");
  return (
    <div className="flex flex-wrap gap-4 text-sm text-foreground">
      <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 sm:min-h-0"><input type="checkbox" checked={p.isRequired} onChange={(e) => p.onRequired(e.target.checked)} className="size-4 accent-primary" /><span>{t("requiredLabel")}</span></label>
      <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 sm:min-h-0"><input type="checkbox" checked={p.needsTranslation} onChange={(e) => p.onTrans(e.target.checked)} className="size-4 accent-primary" /><span>{t("translationLabel")}</span></label>
    </div>
  );
}

function useAddManualFormState(p: Omit<AddStudentDocumentDialogProps, "open">) {
  const t = useTranslations("documents");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [localTypes, setLocalTypes] = React.useState(p.documentTypes);
  const [typeId, setTypeId] = React.useState("");
  const [isRequired, setIsRequired] = React.useState(true);
  const [needsTranslation, setNeedsTranslation] = React.useState(false);
  const [yearLabel, setYearLabel] = React.useState("");
  const [note, setNote] = React.useState("");
  const [creatingType, setCreatingType] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const selectedType = localTypes.find((dt) => dt.id === typeId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!typeId) return;
    setSubmitting(true);
    const res = await addManualStudentDocumentAction({
      studentFileId: p.studentFileId, documentTypeId: typeId, isRequired, needsTranslation,
      yearLabel: selectedType?.onePerYear && yearLabel.trim() ? yearLabel.trim() : undefined,
      note: note.trim() || undefined, locale,
    });
    setSubmitting(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.manualAddedTitle"), tone: "success" });
    p.onOpenChange(false);
    router.refresh();
  }

  return { locale, localTypes, setLocalTypes, typeId, setTypeId, isRequired, setIsRequired, needsTranslation, setNeedsTranslation, yearLabel, setYearLabel, note, setNote, creatingType, setCreatingType, submitting, selectedType, handleSubmit };
}

function AddManualForm(p: Omit<AddStudentDocumentDialogProps, "open">) {
  const t = useTranslations("documents");
  const s = useAddManualFormState(p);
  return (
    <form onSubmit={(e) => void s.handleSubmit(e)} className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="manual-doc-type" className="text-sm font-medium text-foreground">{t("dialogs.addManual.typeLabel")}</label>
          {p.isAdmin && !s.creatingType ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => s.setCreatingType(true)}><Plus className="size-3.5" aria-hidden="true" /><span>{t("dialogs.addManual.newTypeButton")}</span></Button>
          ) : null}
        </div>
        <Combobox id="manual-doc-type" value={s.typeId} onValueChange={s.setTypeId} options={s.localTypes.map((dt) => ({ value: dt.id, label: dt.name }))} placeholder={t("dialogs.addManual.typePlaceholder")} searchPlaceholder={t("dialogs.addManual.typeSearchPlaceholder")} />
      </div>
      {s.creatingType ? <InlineTypeCreator locale={s.locale} onCancel={() => s.setCreatingType(false)} onCreated={(created) => { s.setLocalTypes((prev) => [...prev, created]); s.setTypeId(created.id); s.setCreatingType(false); }} /> : null}
      {s.selectedType?.onePerYear ? <FormField id="manual-doc-year" label={t("dialogs.addYear.yearLabel")}><Input id="manual-doc-year" value={s.yearLabel} onChange={(e) => s.setYearLabel(e.target.value)} placeholder={t("dialogs.addYear.yearPlaceholder")} maxLength={40} /></FormField> : null}
      <ManualDocFlags isRequired={s.isRequired} needsTranslation={s.needsTranslation} onRequired={s.setIsRequired} onTrans={s.setNeedsTranslation} />
      <FormField id="manual-doc-note" label={t("dialogs.addManual.noteLabel")}><Input id="manual-doc-note" value={s.note} onChange={(e) => s.setNote(e.target.value)} placeholder={t("dialogs.addManual.notePlaceholder")} maxLength={500} /></FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => p.onOpenChange(false)}>{t("actions.cancel")}</Button>
        <Button type="submit" disabled={s.submitting || !s.typeId}><Plus className="size-4" aria-hidden="true" /><span>{t("actions.addDocument")}</span></Button>
      </DialogFooter>
    </form>
  );
}

export function AddStudentDocumentDialog(props: AddStudentDocumentDialogProps) {
  const t = useTranslations("documents.dialogs.addManual");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("title")}</DialogTitle><DialogDescription>{t("description")}</DialogDescription></DialogHeader>
        {props.open ? <AddManualForm key={`${props.studentFileId}-${props.documentTypes.length}`} studentFileId={props.studentFileId} documentTypes={props.documentTypes} isAdmin={props.isAdmin} onOpenChange={props.onOpenChange} /> : null}
      </DialogContent>
    </Dialog>
  );
}
