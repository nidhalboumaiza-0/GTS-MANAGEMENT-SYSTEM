"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  reorderDocumentTypeAction,
  reorderLevelAction,
  toggleDocumentTypeActiveAction,
  toggleLevelActiveAction,
} from "../actions";
import { getConfigLocalizedName, type ConfigLevel } from "../types";
import { CatalogItemDialog, type CatalogKind } from "./catalog-dialogs";
import { ConfigActiveBadge, ConfigRowActions } from "./config-status-badge";

function buildCatalogColumns(params: {
  locale: AppLocale;
  rows: ConfigLevel[];
  busyId: string | null;
  t: (k: string) => string;
  onMove: (row: ConfigLevel, dir: "up" | "down") => void;
  onEdit: (row: ConfigLevel) => void;
  onToggle: (row: ConfigLevel) => void;
}): DataTableColumn<ConfigLevel>[] {
  const { locale, rows, busyId, t, onMove, onEdit, onToggle } = params;
  return [
    {
      key: "name",
      header: t("columns.name"),
      hideLabelOnMobile: true,
      cell: (r) => (
        <div className="space-y-0.5">
          <p className="font-medium text-foreground">{getConfigLocalizedName(r, locale)}</p>
          <p className="font-mono text-xs text-muted-foreground">{r.code}</p>
        </div>
      ),
    },
    { key: "names", header: t("columns.translations"), cell: (r) => <span className="text-xs text-muted-foreground">{r.nameFr} · {r.nameEn} · {r.nameAr}</span> },
    { key: "order", header: t("columns.order"), numeric: true, cell: (r) => <span className="tabular-nums">{r.sortOrder}</span> },
    { key: "status", header: t("columns.status"), cell: (r) => <ConfigActiveBadge isActive={r.isActive} /> },
    {
      key: "actions",
      header: t("columns.actions"),
      cell: (r) => {
        const idx = rows.findIndex((item) => item.id === r.id);
        return <ConfigRowActions itemName={getConfigLocalizedName(r, locale)} isActive={r.isActive} isFirst={idx <= 0} isLast={idx === rows.length - 1} busy={busyId === r.id} onMoveUp={() => onMove(r, "up")} onMoveDown={() => onMove(r, "down")} onEdit={() => onEdit(r)} onToggleActive={() => onToggle(r)} />;
      },
    },
  ];
}

function useCatalogController(kind: CatalogKind) {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ConfigLevel | null>(null);
  const [deactivating, setDeactivating] = React.useState<ConfigLevel | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function handleMove(row: ConfigLevel, direction: "up" | "down") {
    setBusyId(row.id);
    const fn = kind === "levels" ? reorderLevelAction : reorderDocumentTypeAction;
    const res = await fn({ id: row.id, direction, locale });
    setBusyId(null);
    if (res.errorKey) toast({ title: t("errors.actionFailed"), tone: "danger" });
    else router.refresh();
  }

  async function handleToggle(row: ConfigLevel, nextActive: boolean) {
    setBusyId(row.id);
    const fn = kind === "levels" ? toggleLevelActiveAction : toggleDocumentTypeActiveAction;
    const res = await fn({ id: row.id, isActive: nextActive, locale });
    setBusyId(null);
    setDeactivating(null);
    if (res.errorKey) toast({ title: t("errors.actionFailed"), tone: "danger" });
    else { toast({ title: t(nextActive ? "toasts.activatedTitle" : "toasts.deactivatedTitle"), tone: "success" }); router.refresh(); }
  }

  return { locale, createOpen, setCreateOpen, editing, setEditing, deactivating, setDeactivating, busyId, handleMove, handleToggle };
}

export function CatalogConfigView({ kind, items }: { kind: CatalogKind; items: ConfigLevel[] }) {
  const t = useTranslations("config");
  const c = useCatalogController(kind);
  const nextSortOrder = items.reduce((m, item) => Math.max(m, item.sortOrder), 0) + 1;
  const columns = buildCatalogColumns({
    locale: c.locale,
    rows: items,
    busyId: c.busyId,
    t,
    onMove: c.handleMove,
    onEdit: c.setEditing,
    onToggle: (row) => (row.isActive ? c.setDeactivating(row) : void c.handleToggle(row, true)),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">{t(`${kind}.description`)}</p>
        <Button type="button" onClick={() => c.setCreateOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          <span>{t(`${kind}.addButton`)}</span>
        </Button>
      </div>
      <DataTable columns={columns} rows={items} getRowKey={(r) => r.id} pageSize={20} caption={t(`tabs.${kind}`)} emptyTitle={t(`${kind}.emptyTitle`)} emptyDescription={t(`${kind}.emptyDescription`)} />
      <CatalogItemDialog kind={kind} open={c.createOpen || c.editing !== null} editing={c.editing} defaultSortOrder={nextSortOrder} onClose={() => { c.setCreateOpen(false); c.setEditing(null); }} />
      <ConfirmDialog
        open={c.deactivating !== null}
        onOpenChange={(o) => { if (!o) c.setDeactivating(null); }}
        title={t(`${kind}.deactivateConfirm.title`, { name: c.deactivating ? getConfigLocalizedName(c.deactivating, c.locale) : "" })}
        description={t(`${kind}.deactivateConfirm.description`)}
        confirmLabel={t("actions.deactivate")}
        pending={c.busyId !== null}
        onConfirm={() => { if (c.deactivating) void c.handleToggle(c.deactivating, false); }}
      />
    </div>
  );
}
