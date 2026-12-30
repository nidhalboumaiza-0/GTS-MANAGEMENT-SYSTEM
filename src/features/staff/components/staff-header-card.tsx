"use client";

import {
  CheckCircle2,
  KeyRound,
  Mail,
  Pencil,
  RotateCcw,
  Shield,
  ShieldCheck,
  ShieldOff,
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

function HeaderBadgesRow({
  member,
  isSelf,
}: {
  member: StaffMember;
  isSelf: boolean;
}) {
  const t = useTranslations("staff");
  const tAuth = useTranslations("auth");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        {member.fullName}
      </h1>
      {isSelf ? <Badge tone="info">{t("badges.you")}</Badge> : null}
      <Badge tone={member.role === "admin" ? "info" : "neutral"}>
        <Shield className="size-3" aria-hidden="true" />
        <span>{tAuth(`roles.${member.role}`)}</span>
      </Badge>
      <Badge tone={member.isActive ? "success" : "danger"}>
        {member.isActive ? (
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
        ) : (
          <XCircle className="size-3.5" aria-hidden="true" />
        )}
        <span>{t(`statuses.${member.isActive ? "active" : "disabled"}`)}</span>
      </Badge>
      {member.mustChangePassword ? (
        <Badge tone="warning">
          <KeyRound className="size-3" aria-hidden="true" />
          <span>{t("badges.mustChangePassword")}</span>
        </Badge>
      ) : null}
    </div>
  );
}

function HeaderIdentity({
  member,
  isSelf,
}: {
  member: StaffMember;
  isSelf: boolean;
}) {
  const t = useTranslations("staff");
  return (
    <div className="space-y-2.5">
      <HeaderBadgesRow member={member} isSelf={isSelf} />
      <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
        {member.email ? (
          <span className="inline-flex items-center gap-1.5">
            <Mail className="size-4" aria-hidden="true" />
            <span dir="ltr">{member.email}</span>
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Users className="size-4" aria-hidden="true" />
          <span>{t("detail.studentCountLabel", { count: member.studentCount })}</span>
        </span>
      </div>
    </div>
  );
}

function HeaderActions(p: {
  member: StaffMember;
  isSelf: boolean;
  enabling: boolean;
  onEdit: () => void;
  onChangeRole: () => void;
  onResetPassword: () => void;
  onDisable: () => void;
  onEnable: () => void;
}) {
  const t = useTranslations("staff");
  const canToggleRole = !p.isSelf && p.member.isActive;
  const promoting = p.member.role !== "admin";
  const RoleIcon = promoting ? ShieldCheck : ShieldOff;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canToggleRole ? (
        <Button type="button" variant={promoting ? "default" : "outline"} size="sm" onClick={p.onChangeRole}>
          <RoleIcon className="size-4" aria-hidden="true" />
          <span>{t(promoting ? "actions.promoteAdmin" : "actions.demoteAdmin")}</span>
        </Button>
      ) : null}
      <Button type="button" variant="outline" size="sm" onClick={p.onEdit}>
        <Pencil className="size-4" aria-hidden="true" />
        <span>{t("actions.edit")}</span>
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={p.onResetPassword}>
        <RotateCcw className="size-4" aria-hidden="true" />
        <span>{t("actions.resetPassword")}</span>
      </Button>
      {p.member.isActive ? (
        !p.isSelf ? (
          <Button type="button" variant="destructive" size="sm" onClick={p.onDisable}>
            <UserX className="size-4" aria-hidden="true" />
            <span>{t("actions.disable")}</span>
          </Button>
        ) : null
      ) : (
        <Button type="button" variant="default" size="sm" disabled={p.enabling} onClick={p.onEnable}>
          <UserCheck className="size-4" aria-hidden="true" />
          <span>{t("actions.enable")}</span>
        </Button>
      )}
    </div>
  );
}

export function StaffHeaderCard(props: {
  member: StaffMember;
  isSelf: boolean;
  enabling: boolean;
  onEdit: () => void;
  onChangeRole: () => void;
  onResetPassword: () => void;
  onDisable: () => void;
  onEnable: () => void;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <HeaderIdentity member={props.member} isSelf={props.isSelf} />
          <HeaderActions {...props} />
        </div>
      </CardContent>
    </Card>
  );
}
