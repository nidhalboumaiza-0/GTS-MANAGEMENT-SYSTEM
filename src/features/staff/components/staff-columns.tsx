"use client";

import {
  CheckCircle2,
  KeyRound,
  Shield,
  Users,
  XCircle,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import type { DataTableColumn } from "@/components/ui/data-table";
import type { StaffMember } from "../types";
import { StaffActionsCell, type StaffTranslator } from "./staff-actions-cell";

function StaffNameCell({
  row,
  isSelf,
  t,
}: {
  row: StaffMember;
  isSelf: boolean;
  t: StaffTranslator;
}) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/staff/${row.id}`}
          className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
        >
          {row.fullName}
        </Link>
        {isSelf ? <Badge tone="info">{t("badges.you")}</Badge> : null}
      </div>
      {row.mustChangePassword ? (
        <Badge tone="warning">
          <KeyRound className="size-3" aria-hidden="true" />
          <span>{t("badges.mustChangePassword")}</span>
        </Badge>
      ) : null}
    </div>
  );
}

function StaffStatusBadge({
  isActive,
  t,
}: {
  isActive: boolean;
  t: StaffTranslator;
}) {
  return isActive ? (
    <Badge tone="success">
      <CheckCircle2 className="size-3.5" aria-hidden="true" />
      <span>{t("statuses.active")}</span>
    </Badge>
  ) : (
    <Badge tone="danger">
      <XCircle className="size-3.5" aria-hidden="true" />
      <span>{t("statuses.disabled")}</span>
    </Badge>
  );
}

function buildInfoColumns(
  currentUserId: string,
  t: StaffTranslator,
  tAuth: (key: string) => string,
): DataTableColumn<StaffMember>[] {
  return [
    {
      key: "name",
      header: t("columns.name"),
      cell: (row) => <StaffNameCell row={row} isSelf={row.id === currentUserId} t={t} />,
    },
    {
      key: "email",
      header: t("columns.email"),
      cell: (row) => <span dir="ltr" className="text-muted-foreground">{row.email || "—"}</span>,
    },
    {
      key: "role",
      header: t("columns.role"),
      cell: (row) => (
        <Badge tone={row.role === "admin" ? "info" : "neutral"}>
          <Shield className="size-3" aria-hidden="true" />
          <span>{tAuth(`roles.${row.role}`)}</span>
        </Badge>
      ),
    },
    {
      key: "status",
      header: t("columns.status"),
      cell: (row) => <StaffStatusBadge isActive={row.isActive} t={t} />,
    },
    {
      key: "students",
      header: t("columns.students"),
      numeric: true,
      cell: (row) => (
        <span className="inline-flex items-center gap-1.5 font-medium tabular-nums text-foreground">
          <Users className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>{row.studentCount}</span>
        </span>
      ),
    },
  ];
}

export function buildStaffColumns(params: {
  currentUserId: string;
  enablingId: string | null;
  t: StaffTranslator;
  tAuth: (key: string) => string;
  onEdit: (row: StaffMember) => void;
  onChangeRole: (row: StaffMember) => void;
  onResetPassword: (row: StaffMember) => void;
  onDisable: (row: StaffMember) => void;
  onEnable: (row: StaffMember) => void;
}): DataTableColumn<StaffMember>[] {
  const { currentUserId, enablingId, t, tAuth } = params;
  return [
    ...buildInfoColumns(currentUserId, t, tAuth),
    {
      key: "actions",
      header: t("columns.actions"),
      hideLabelOnMobile: true,
      cell: (row) => (
        <StaffActionsCell
          row={row}
          isSelf={row.id === currentUserId}
          enablingId={enablingId}
          t={t}
          onEdit={params.onEdit}
          onChangeRole={params.onChangeRole}
          onResetPassword={params.onResetPassword}
          onDisable={params.onDisable}
          onEnable={params.onEnable}
        />
      ),
    },
  ];
}
