"use client";

import {
  History,
  Pencil,
  RotateCcw,
  UserCheck,
  UserX,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import type { StaffMember } from "../types";

export type StaffTranslator = (
  key: string,
  values?: Record<string, string | number>,
) => string;

function StaffStatusActionButton({
  row,
  isSelf,
  enablingId,
  t,
  onDisable,
  onEnable,
}: {
  row: StaffMember;
  isSelf: boolean;
  enablingId: string | null;
  t: StaffTranslator;
  onDisable: (row: StaffMember) => void;
  onEnable: (row: StaffMember) => void;
}) {
  if (!row.isActive) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={enablingId === row.id}
        aria-label={t("actions.enableLabel", { name: row.fullName })}
        onClick={() => onEnable(row)}
      >
        <UserCheck className="size-3.5" aria-hidden="true" />
        <span>{t("actions.enable")}</span>
      </Button>
    );
  }
  if (isSelf) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={t("actions.disableLabel", { name: row.fullName })}
      onClick={() => onDisable(row)}
      className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
    >
      <UserX className="size-3.5" aria-hidden="true" />
      <span>{t("actions.disable")}</span>
    </Button>
  );
}

interface StaffActionsCellProps {
  row: StaffMember;
  isSelf: boolean;
  enablingId: string | null;
  t: StaffTranslator;
  onEdit: (row: StaffMember) => void;
  onResetPassword: (row: StaffMember) => void;
  onDisable: (row: StaffMember) => void;
  onEnable: (row: StaffMember) => void;
}

export function StaffActionsCell({ row, isSelf, enablingId, t, onEdit, onResetPassword, onDisable, onEnable }: StaffActionsCellProps) {
  return (
    <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
      <Button asChild variant="outline" size="sm">
        <Link href={`/staff/${row.id}?tab=history`}>
          <History className="size-3.5" aria-hidden="true" />
          <span>{t("actions.history")}</span>
        </Link>
      </Button>
      <Button type="button" variant="ghost" size="sm" aria-label={t("actions.editLabel", { name: row.fullName })} title={t("actions.edit")} onClick={() => onEdit(row)} className="px-2">
        <Pencil className="size-3.5" aria-hidden="true" />
        <span className="sr-only">{t("actions.edit")}</span>
      </Button>
      <Button type="button" variant="ghost" size="sm" aria-label={t("actions.resetPasswordLabel", { name: row.fullName })} title={t("actions.resetPassword")} onClick={() => onResetPassword(row)} className="px-2">
        <RotateCcw className="size-3.5" aria-hidden="true" />
        <span className="sr-only">{t("actions.resetPassword")}</span>
      </Button>
      <StaffStatusActionButton row={row} isSelf={isSelf} enablingId={enablingId} t={t} onDisable={onDisable} onEnable={onEnable} />
    </div>
  );
}
