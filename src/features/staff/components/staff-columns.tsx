"use client";

import {
  CheckCircle2,
  History,
  KeyRound,
  Pencil,
  RotateCcw,
  Shield,
  UserCheck,
  UserX,
  Users,
  XCircle,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DataTableColumn } from "@/components/ui/data-table";
import type { StaffMember } from "../types";

export function buildStaffColumns({
  currentUserId,
  enablingId,
  t,
  tAuth,
  onEdit,
  onResetPassword,
  onDisable,
  onEnable,
}: {
  currentUserId: string;
  enablingId: string | null;
  t: (key: string, values?: Record<string, string | number>) => string;
  tAuth: (key: string) => string;
  onEdit: (row: StaffMember) => void;
  onResetPassword: (row: StaffMember) => void;
  onDisable: (row: StaffMember) => void;
  onEnable: (row: StaffMember) => void;
}): DataTableColumn<StaffMember>[] {
  return [
    {
      key: "name",
      header: t("columns.name"),
      cell: (row) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/staff/${row.id}`}
              className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              {row.fullName}
            </Link>
            {row.id === currentUserId ? (
              <Badge tone="info">{t("badges.you")}</Badge>
            ) : null}
          </div>
          {row.mustChangePassword ? (
            <div>
              <Badge tone="warning">
                <KeyRound className="size-3" aria-hidden="true" />
                <span>{t("badges.mustChangePassword")}</span>
              </Badge>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "email",
      header: t("columns.email"),
      cell: (row) => (
        <span dir="ltr" className="text-muted-foreground">
          {row.email || "—"}
        </span>
      ),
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
      cell: (row) =>
        row.isActive ? (
          <Badge tone="success">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            <span>{t("statuses.active")}</span>
          </Badge>
        ) : (
          <Badge tone="danger">
            <XCircle className="size-3.5" aria-hidden="true" />
            <span>{t("statuses.disabled")}</span>
          </Badge>
        ),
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
    {
      key: "actions",
      header: t("columns.actions"),
      hideLabelOnMobile: true,
      cell: (row) => {
        const isSelf = row.id === currentUserId;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button asChild variant="outline" size="sm">
              <Link href={`/staff/${row.id}?tab=history`}>
                <History className="size-3.5" aria-hidden="true" />
                <span>{t("actions.history")}</span>
              </Link>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t("actions.editLabel", { name: row.fullName })}
              onClick={() => onEdit(row)}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              <span>{t("actions.edit")}</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t("actions.resetPasswordLabel", {
                name: row.fullName,
              })}
              onClick={() => onResetPassword(row)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{t("actions.resetPassword")}</span>
            </Button>

            {row.isActive ? (
              !isSelf ? (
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
              ) : null
            ) : (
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
            )}
          </div>
        );
      },
    },
  ];
}
