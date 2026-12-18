"use client";

import * as React from "react";
import { CheckCircle2, MinusCircle, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveStudyFieldAction, setStudyFieldActiveAction } from "../admin-actions";
import type { StudyFieldAdminItem } from "../types";

function StudyFieldDialogForm({
  editing,
  pending,
  onSubmit,
  onCancel,
}: {
  editing: StudyFieldAdminItem | null;
  pending: boolean;
  onSubmit: (values: { code: string; nameFr: string; nameEn: string; nameAr: string; sortOrder: number }) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("universities.studyFields");
  const tCommon = useTranslations("common");
  const [code, setCode] = React.useState(editing?.code ?? "");
  const [nameFr, setNameFr] = React.useState(editing?.nameFr ?? "");
  const [nameEn, setNameEn] = React.useState(editing?.nameEn ?? "");
  const [nameAr, setNameAr] = React.useState(editing?.nameAr ?? "");
  const [sortOrder, setSortOrder] = React.useState(String(editing?.sortOrder ?? 0));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ code, nameFr, nameEn, nameAr, sortOrder: Number(sortOrder) || 0 });
      }}
      className="mt-4 space-y-3"
    >
      <Input required dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="computer_science" aria-label={t("codeLabel")} />
      <Input required value={nameFr} onChange={(e) => setNameFr(e.target.value)} placeholder={t("nameFrPlaceholder")} aria-label={t("nameFrLabel")} />
      <Input required value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder={t("nameEnPlaceholder")} aria-label={t("nameEnLabel")} />
      <Input required dir="rtl" value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder={t("nameArPlaceholder")} aria-label={t("nameArLabel")} />
      <Input type="number" dir="ltr" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} placeholder={t("orderPlaceholder")} aria-label={t("orderLabel")} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending}>{t("saveButton")}</Button>
      </DialogFooter>
    </form>
  );
}

function StudyFieldDialog({
  open,
  editing,
  onOpenChange,
}: {
  open: boolean;
  editing: StudyFieldAdminItem | null;
  onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslations("universities.studyFields");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(values: { code: string; nameFr: string; nameEn: string; nameAr: string; sortOrder: number }) {
    setPending(true);
    const res = await saveStudyFieldAction({ id: editing?.id, ...values, locale });
    setPending(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    onOpenChange(false);
    toast({ title: t("savedToast"), tone: "success" });
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(editing ? "editTitle" : "createTitle")}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <StudyFieldDialogForm editing={editing} pending={pending} onSubmit={(v) => void handleSubmit(v)} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function useStudyFieldColumns(
  onEdit: (item: StudyFieldAdminItem) => void,
  onToggle: (item: StudyFieldAdminItem) => void,
): DataTableColumn<StudyFieldAdminItem>[] {
  const t = useTranslations("universities.studyFields");
  return [
    { key: "code", header: t("codeLabel"), cell: (f) => <code className="text-xs">{f.code}</code> },
    { key: "names", header: t("translationsLabel"), cell: (f) => <span className="text-sm">{f.nameFr} · {f.nameEn} · {f.nameAr}</span> },
    { key: "aliases", header: t("aliasesLabel"), cell: (f) => <Badge tone="neutral">{f.aliasCount}</Badge> },
    {
      key: "status",
      header: t("statusLabel"),
      cell: (f) => (
        <Badge tone={f.isActive ? "success" : "neutral"}>
          {f.isActive ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : <MinusCircle className="size-3.5" aria-hidden="true" />}
          <span>{t(f.isActive ? "active" : "inactive")}</span>
        </Badge>
      ),
    },
    {
      key: "actions",
      header: t("actionsLabel"),
      cell: (f) => (
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => onEdit(f)}>{t("editButton")}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => onToggle(f)}>{t(f.isActive ? "deactivate" : "activate")}</Button>
        </div>
      ),
    },
  ];
}

export function AdminStudyFieldsView({ fields }: { fields: StudyFieldAdminItem[] }) {
  const t = useTranslations("universities.studyFields");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = React.useState<StudyFieldAdminItem | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  async function toggleActive(item: StudyFieldAdminItem) {
    const res = await setStudyFieldActiveAction({ id: item.id, isActive: !item.isActive, locale });
    if (!res.ok) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    toast({ title: t("savedToast"), tone: "success" });
    router.refresh();
  }

  const columns = useStudyFieldColumns(
    (f) => { setEditing(f); setDialogOpen(true); },
    (f) => void toggleActive(f),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-foreground">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button type="button" size="sm" onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="size-4" aria-hidden="true" />
          <span>{t("addButton")}</span>
        </Button>
      </div>
      <Card>
        <CardContent className="pt-6">
          <DataTable rows={fields} columns={columns} getRowKey={(f) => f.id} pageSize={20} emptyTitle={t("emptyTitle")} />
        </CardContent>
      </Card>
      {dialogOpen ? <StudyFieldDialog key={editing?.id ?? "new"} open={dialogOpen} editing={editing} onOpenChange={setDialogOpen} /> : null}
    </div>
  );
}
