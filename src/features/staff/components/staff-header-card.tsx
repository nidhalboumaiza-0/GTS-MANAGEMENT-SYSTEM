"use client";

import {
  CheckCircle2,
  KeyRound,
  Mail,
  Pencil,
  RotateCcw,
  Shield,
  UserCheck,
  UserX,
  Users,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { StaffMember } from "../types";

export function StaffHeaderCard({
  member,
  isSelf,
  enabling,
  onEdit,
  onResetPassword,
  onDisable,
  onEnable,
}: {
  member: StaffMember;
  isSelf: boolean;
  enabling: boolean;
  onEdit: () => void;
  onResetPassword: () => void;
  onDisable: () => void;
  onEnable: () => void;
}) {
  const t = useTranslations("staff");
  const tAuth = useTranslations("auth");

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {member.fullName}
              </h1>
              {isSelf ? <Badge tone="info">{t("badges.you")}</Badge> : null}
              <Badge tone={member.role === "admin" ? "info" : "neutral"}>
                <Shield className="size-3" aria-hidden="true" />
                <span>{tAuth(`roles.${member.role}`)}</span>
              </Badge>
              {member.isActive ? (
                <Badge tone="success">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  <span>{t("statuses.active")}</span>
                </Badge>
              ) : (
                <Badge tone="danger">
                  <XCircle className="size-3.5" aria-hidden="true" />
                  <span>{t("statuses.disabled")}</span>
                </Badge>
              )}
              {member.mustChangePassword ? (
                <Badge tone="warning">
                  <KeyRound className="size-3" aria-hidden="true" />
                  <span>{t("badges.mustChangePassword")}</span>
                </Badge>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              {member.email ? (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="size-4" aria-hidden="true" />
                  <span dir="ltr">{member.email}</span>
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Users className="size-4" aria-hidden="true" />
                <span>
                  {t("detail.studentCountLabel", {
                    count: member.studentCount,
                  })}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onEdit}>
              <Pencil className="size-4" aria-hidden="true" />
              <span>{t("actions.edit")}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResetPassword}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>{t("actions.resetPassword")}</span>
            </Button>

            {member.isActive ? (
              !isSelf ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={onDisable}
                >
                  <UserX className="size-4" aria-hidden="true" />
                  <span>{t("actions.disable")}</span>
                </Button>
              ) : null
            ) : (
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={enabling}
                onClick={onEnable}
              >
                <UserCheck className="size-4" aria-hidden="true" />
                <span>{t("actions.enable")}</span>
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
