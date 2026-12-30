"use client";

import { History, Pencil, RotateCcw, ShieldCheck, ShieldOff, UserCheck, UserX } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import type { StaffMember } from "../types";

export type StaffTranslator = (key: string, values?: Record<string, string | number>) => string;

function StaffRoleActionButton({
  row, isSelf, t, onChangeRole,
}: {
  row: StaffMember; isSelf: boolean; t: StaffTranslator; onChangeRole: (row: StaffMember) => void;
}) {
  if (isSelf || !row.isActive) return null;
  const promoting = row.role !== "admin";
  const Icon = promoting ? ShieldCheck : ShieldOff;
  return (
    <Button
      type="button" variant="ghost" size="sm"
      aria-label={t(promoting ? "actions.promoteAdminLabel" : "actions.demoteAdminLabel", { name: row.fullName })}
      onClick={() => onChangeRole(row)}
      className={promoting ? "text-primary hover:bg-primary-subtle" : "text-warning-fg hover:bg-warning-bg"}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{t(promoting ? "actions.promoteAdmin" : "actions.demoteAdmin")}</span>
    </Button>
  );
}

function StaffStatusActionButton({
  row, isSelf, enablingId, t, onDisable, onEnable,
}: {
  row: StaffMember; isSelf: boolean; enablingId: string | null; t: StaffTranslator;
  onDisable: (row: StaffMember) => void; onEnable: (row: StaffMember) => void;
}) {
  if (!row.isActive) {
    return (
      <Button type="button" variant="outline" size="sm" disabled={enablingId === row.id} aria-label={t("actions.enableLabel", { name: row.fullName })} onClick={() => onEnable(row)}>
        <UserCheck className="size-3.5" aria-hidden="true" />
        <span>{t("actions.enable")}</span>
      </Button>
    );
  }
  if (isSelf) return null;
  return (
    <Button type="button" variant="ghost" size="sm" aria-label={t("actions.disableLabel", { name: row.fullName })} onClick={() => onDisable(row)} className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg">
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
  onChangeRole: (row: StaffMember) => void;
  onResetPassword: (row: StaffMember) => void;
  onDisable: (row: StaffMember) => void;
  onEnable: (row: StaffMember) => void;
}

export function StaffActionsCell(p: StaffActionsCellProps) {
  return (
    <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
      <Button asChild variant="outline" size="sm">
        <Link href={`/staff/${p.row.id}?tab=history`}><History className="size-3.5" aria-hidden="true" /><span>{p.t("actions.history")}</span></Link>
      </Button>
      <StaffRoleActionButton row={p.row} isSelf={p.isSelf} t={p.t} onChangeRole={p.onChangeRole} />
      <Button type="button" variant="ghost" size="sm" aria-label={p.t("actions.editLabel", { name: p.row.fullName })} title={p.t("actions.edit")} onClick={() => p.onEdit(p.row)} className="px-2">
        <Pencil className="size-3.5" aria-hidden="true" /><span className="sr-only">{p.t("actions.edit")}</span>
      </Button>
      <Button type="button" variant="ghost" size="sm" aria-label={p.t("actions.resetPasswordLabel", { name: p.row.fullName })} title={p.t("actions.resetPassword")} onClick={() => p.onResetPassword(p.row)} className="px-2">
        <RotateCcw className="size-3.5" aria-hidden="true" /><span className="sr-only">{p.t("actions.resetPassword")}</span>
      </Button>
      <StaffStatusActionButton row={p.row} isSelf={p.isSelf} enablingId={p.enablingId} t={p.t} onDisable={p.onDisable} onEnable={p.onEnable} />
    </div>
  );
}
