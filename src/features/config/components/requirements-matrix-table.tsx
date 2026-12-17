"use client";

import { useLocale, useTranslations } from "next-intl";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  getConfigLocalizedName,
  type ConfigDocumentType,
  type MatrixDocumentState,
} from "../types";
import { ConfigActiveBadge } from "./config-status-badge";

interface MatrixRow {
  documentType: ConfigDocumentType;
  required: boolean;
  needsTranslation: boolean;
}

function MatrixCheckbox({
  id,
  checked,
  disabled,
  label,
  onChange,
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "inline-flex min-h-touch items-center gap-2 rounded-control px-1.5 sm:min-h-control",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      )}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded-sm border-border-strong accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </label>
  );
}

function buildMatrixColumns(params: {
  locale: AppLocale;
  t: (key: string, values?: Record<string, string>) => string;
  onToggleRequired: (documentTypeId: string, required: boolean) => void;
  onToggleTranslation: (documentTypeId: string, needsTranslation: boolean) => void;
}): DataTableColumn<MatrixRow>[] {
  const { locale, t, onToggleRequired, onToggleTranslation } = params;
  return [
    {
      key: "document",
      header: t("matrix.columns.document"),
      hideLabelOnMobile: true,
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-foreground">{getConfigLocalizedName(row.documentType, locale)}</span>
          {!row.documentType.isActive ? <ConfigActiveBadge isActive={false} /> : null}
        </div>
      ),
    },
    {
      key: "required",
      header: t("matrix.columns.required"),
      cell: (row) => (
        <MatrixCheckbox id={`req-${row.documentType.id}`} checked={row.required} label={t("matrix.toggleRequired", { name: getConfigLocalizedName(row.documentType, locale) })} onChange={(n) => onToggleRequired(row.documentType.id, n)} />
      ),
    },
    {
      key: "translation",
      header: t("matrix.columns.needsTranslation"),
      cell: (row) => (
        <MatrixCheckbox id={`trans-${row.documentType.id}`} checked={row.required && row.needsTranslation} disabled={!row.required} label={t("matrix.toggleTranslation", { name: getConfigLocalizedName(row.documentType, locale) })} onChange={(n) => onToggleTranslation(row.documentType.id, n)} />
      ),
    },
  ];
}

export function RequirementsMatrixTable({
  documentTypes,
  stateMap,
  onToggleRequired,
  onToggleTranslation,
}: {
  documentTypes: ConfigDocumentType[];
  stateMap: Record<string, MatrixDocumentState>;
  onToggleRequired: (documentTypeId: string, required: boolean) => void;
  onToggleTranslation: (documentTypeId: string, needsTranslation: boolean) => void;
}) {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const rows: MatrixRow[] = documentTypes
    .filter((dt) => dt.isActive || stateMap[dt.id]?.required)
    .map((dt) => ({ documentType: dt, required: stateMap[dt.id]?.required ?? false, needsTranslation: stateMap[dt.id]?.needsTranslation ?? false }));

  const columns = buildMatrixColumns({ locale, t, onToggleRequired, onToggleTranslation });

  return (
    <DataTable columns={columns} rows={rows} getRowKey={(r) => r.documentType.id} caption={t("matrix.caption")} emptyTitle={t("matrix.emptyTitle")} emptyDescription={t("matrix.emptyDescription")} />
  );
}
