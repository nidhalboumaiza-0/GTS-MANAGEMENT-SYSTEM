"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryLabel } from "@/components/ui/country-flag";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { reorderCountryAction, toggleCountryActiveAction } from "../actions";
import { getConfigLocalizedName, type ConfigCountry } from "../types";
import { ConfigActiveBadge, ConfigRowActions } from "./config-status-badge";
import { AddCountryDialog, EditCountryDialog } from "./country-dialogs";

function buildCountryColumns(params: {
  locale: AppLocale;
  rows: ConfigCountry[];
  busyId: string | null;
  t: (k: string) => string;
  onMove: (row: ConfigCountry, dir: "up" | "down") => void;
  onEdit: (row: ConfigCountry) => void;
  onToggle: (row: ConfigCountry) => void;
}): DataTableColumn<ConfigCountry>[] {
  const { locale, rows, busyId, t, onMove, onEdit, onToggle } = params;
  return [
    {
      key: "country",
      header: t("columns.country"),
      hideLabelOnMobile: true,
      cell: (r) => (
        <div className="space-y-0.5">
          <CountryLabel code={r.code} name={getConfigLocalizedName(r, locale)} size="md" className="font-medium text-foreground" />
          <p className="font-mono text-xs uppercase text-muted-foreground">{r.code}</p>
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

function useCountriesController() {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ConfigCountry | null>(null);
  const [deactivating, setDeactivating] = React.useState<ConfigCountry | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function handleMove(row: ConfigCountry, direction: "up" | "down") {
    setBusyId(row.id);
    const res = await reorderCountryAction({ id: row.id, direction, locale });
    setBusyId(null);
    if (res.errorKey) toast({ title: t("errors.actionFailed"), tone: "danger" });
    else router.refresh();
  }

  async function handleToggle(row: ConfigCountry, nextActive: boolean) {
    setBusyId(row.id);
    const res = await toggleCountryActiveAction({ id: row.id, isActive: nextActive, locale });
    setBusyId(null);
    setDeactivating(null);
    if (res.errorKey) toast({ title: t("errors.actionFailed"), tone: "danger" });
    else { toast({ title: t(nextActive ? "toasts.activatedTitle" : "toasts.deactivatedTitle"), tone: "success" }); router.refresh(); }
  }

  return { locale, addOpen, setAddOpen, editing, setEditing, deactivating, setDeactivating, busyId, handleMove, handleToggle };
}

export function CountriesConfigView({ countries }: { countries: ConfigCountry[] }) {
  const t = useTranslations("config");
  const c = useCountriesController();
  const nextSortOrder = countries.reduce((m, row) => Math.max(m, row.sortOrder), 0) + 1;
  const columns = buildCountryColumns({
    locale: c.locale,
    rows: countries,
    busyId: c.busyId,
    t,
    onMove: c.handleMove,
    onEdit: c.setEditing,
    onToggle: (row) => (row.isActive ? c.setDeactivating(row) : void c.handleToggle(row, true)),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">{t("countries.description")}</p>
        <Button type="button" onClick={() => c.setAddOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          <span>{t("countries.addButton")}</span>
        </Button>
      </div>
      <DataTable columns={columns} rows={countries} getRowKey={(r) => r.id} pageSize={20} caption={t("tabs.countries")} emptyTitle={t("countries.emptyTitle")} emptyDescription={t("countries.emptyDescription")} />
      <AddCountryDialog open={c.addOpen} existingCodes={countries.map((row) => row.code)} defaultSortOrder={nextSortOrder} onOpenChange={c.setAddOpen} />
      <EditCountryDialog country={c.editing} onClose={() => c.setEditing(null)} />
      <ConfirmDialog
        open={c.deactivating !== null}
        onOpenChange={(o) => { if (!o) c.setDeactivating(null); }}
        title={t("countries.deactivateConfirm.title", { name: c.deactivating ? getConfigLocalizedName(c.deactivating, c.locale) : "" })}
        description={t("countries.deactivateConfirm.description")}
        confirmLabel={t("actions.deactivate")}
        pending={c.busyId !== null}
        onConfirm={() => { if (c.deactivating) void c.handleToggle(c.deactivating, false); }}
      />
    </div>
  );
}
