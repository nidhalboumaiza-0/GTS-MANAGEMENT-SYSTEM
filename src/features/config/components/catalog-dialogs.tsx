"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  createDocumentTypeAction,
  createLevelAction,
  updateDocumentTypeAction,
  updateLevelAction,
} from "../actions";
import type { ConfigLevel } from "../types";

export type CatalogKind = "levels" | "documentTypes";

function CatalogLocalizedFields(p: {
  kind: CatalogKind;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  sortOrder: string;
  onFr: (v: string) => void;
  onEn: (v: string) => void;
  onAr: (v: string) => void;
  onOrder: (v: string) => void;
}) {
  const t = useTranslations("config");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FormField id={`${p.kind}-fr`} label={t("fields.nameFr")} required>
        <Input id={`${p.kind}-fr`} placeholder={t(`${p.kind}.placeholders.nameFr`)} value={p.nameFr} onChange={(e) => p.onFr(e.target.value)} required />
      </FormField>
      <FormField id={`${p.kind}-en`} label={t("fields.nameEn")} required>
        <Input id={`${p.kind}-en`} placeholder={t(`${p.kind}.placeholders.nameEn`)} value={p.nameEn} onChange={(e) => p.onEn(e.target.value)} required />
      </FormField>
      <FormField id={`${p.kind}-ar`} label={t("fields.nameAr")} required>
        <Input id={`${p.kind}-ar`} dir="rtl" placeholder={t(`${p.kind}.placeholders.nameAr`)} value={p.nameAr} onChange={(e) => p.onAr(e.target.value)} required />
      </FormField>
      <FormField id={`${p.kind}-order`} label={t("fields.sortOrder")} required>
        <Input id={`${p.kind}-order`} type="number" dir="ltr" min={0} max={9999} placeholder={t(`${p.kind}.placeholders.sortOrder`)} value={p.sortOrder} onChange={(e) => p.onOrder(e.target.value)} required />
      </FormField>
    </div>
  );
}

function CatalogItemFormBody({
  kind,
  editing,
  defaultSortOrder,
  onClose,
}: {
  kind: CatalogKind;
  editing: ConfigLevel | null;
  defaultSortOrder: number;
  onClose: () => void;
}) {
  const t = useTranslations("config");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [nameFr, setNameFr] = React.useState(editing?.nameFr ?? "");
  const [nameEn, setNameEn] = React.useState(editing?.nameEn ?? "");
  const [nameAr, setNameAr] = React.useState(editing?.nameAr ?? "");
  const [sortOrder, setSortOrder] = React.useState(String(editing?.sortOrder ?? defaultSortOrder));
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = { nameFr, nameEn, nameAr, sortOrder: Number(sortOrder), locale };
    const fn = editing
      ? (p: typeof payload) => (kind === "levels" ? updateLevelAction({ id: editing.id, ...p }) : updateDocumentTypeAction({ id: editing.id, ...p }))
      : kind === "levels" ? createLevelAction : createDocumentTypeAction;
    const res = await fn(payload);
    setSaving(false);
    if (res.errorKey) { setErrorKey(res.errorKey); return; }
    toast({ title: t(editing ? `${kind}.toasts.updatedTitle` : `${kind}.toasts.createdTitle`), tone: "success" });
    onClose();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <CatalogLocalizedFields kind={kind} nameFr={nameFr} nameEn={nameEn} nameAr={nameAr} sortOrder={sortOrder} onFr={setNameFr} onEn={setNameEn} onAr={setNameAr} onOrder={setSortOrder} />
      {errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`errors.${errorKey}`)}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={saving}>{saving ? t("actions.saving") : t("actions.save")}</Button>
      </DialogFooter>
    </form>
  );
}

export function CatalogItemDialog({
  kind,
  open,
  editing,
  defaultSortOrder,
  onClose,
}: {
  kind: CatalogKind;
  open: boolean;
  editing: ConfigLevel | null;
  defaultSortOrder: number;
  onClose: () => void;
}) {
  const t = useTranslations("config");
  const dialogKey = editing ? "editDialog" : "createDialog";
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${kind}.${dialogKey}.title`)}</DialogTitle>
          <DialogDescription>{t(`${kind}.${dialogKey}.description`)}</DialogDescription>
        </DialogHeader>
        {open ? <CatalogItemFormBody key={editing?.id ?? "new"} kind={kind} editing={editing} defaultSortOrder={defaultSortOrder} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}
