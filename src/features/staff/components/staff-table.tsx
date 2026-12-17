"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { enableStaffAction } from "../actions";
import type { StaffMember } from "../types";
import { CreateStaffDialog } from "./create-staff-dialog";
import { DisableStaffDialog } from "./disable-staff-dialog";
import { EditStaffDialog } from "./edit-staff-dialog";
import { ResetPasswordConfirmDialog } from "./reset-password-dialog";
import { buildStaffColumns } from "./staff-columns";
import {
  TemporaryPasswordDialog,
  type TemporaryPasswordReveal,
} from "./temporary-password-dialog";

interface StaffTableProps {
  members: StaffMember[];
  currentUserId: string;
}

export function StaffTable({ members, currentUserId }: StaffTableProps) {
  const t = useTranslations("staff");
  const tAuth = useTranslations("auth");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();

  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "disabled"
  >("all");

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingMember, setEditingMember] = React.useState<StaffMember | null>(
    null,
  );
  const [resetMember, setResetMember] = React.useState<StaffMember | null>(
    null,
  );
  const [disableMember, setDisableMember] = React.useState<StaffMember | null>(
    null,
  );
  const [tempPasswordReveal, setTempPasswordReveal] =
    React.useState<TemporaryPasswordReveal | null>(null);
  const [enablingId, setEnablingId] = React.useState<string | null>(null);

  const activeCount = React.useMemo(
    () => members.filter((m) => m.isActive).length,
    [members],
  );
  const disabledCount = members.length - activeCount;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter === "active" && !m.isActive) return false;
      if (statusFilter === "disabled" && m.isActive) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
      );
    });
  }, [members, query, statusFilter]);

  const activeCandidates = React.useMemo(
    () =>
      members
        .filter((m) => m.isActive && m.id !== disableMember?.id)
        .map((m) => ({ id: m.id, fullName: m.fullName, role: m.role })),
    [members, disableMember],
  );

  async function handleEnable(member: StaffMember) {
    setEnablingId(member.id);
    const res = await enableStaffAction({ staffId: member.id, locale });
    setEnablingId(null);

    if (res.errorKey) {
      toast({
        title: t("errors.actionFailed"),
        description: t(`errors.${res.errorKey}`),
        tone: "danger",
      });
      return;
    }

    toast({
      title: t("toasts.enabledTitle"),
      description: t("toasts.enabledDescription", { name: member.fullName }),
      tone: "success",
    });
    router.refresh();
  }

  const columns = buildStaffColumns({
    currentUserId,
    enablingId,
    t,
    tAuth,
    onEdit: setEditingMember,
    onResetPassword: setResetMember,
    onDisable: setDisableMember,
    onEnable: handleEnable,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          <span>{t("actions.create")}</span>
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("filters.searchPlaceholder")}
              aria-label={t("filters.searchPlaceholder")}
            />
          </div>

          <div
            role="group"
            aria-label={t("filters.statusLabel")}
            className="flex flex-wrap items-center gap-2"
          >
            <Button
              type="button"
              size="sm"
              variant={statusFilter === "all" ? "default" : "outline"}
              onClick={() => setStatusFilter("all")}
            >
              {t("filters.all", { count: members.length })}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={statusFilter === "active" ? "default" : "outline"}
              onClick={() => setStatusFilter("active")}
            >
              {t("filters.active", { count: activeCount })}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={statusFilter === "disabled" ? "default" : "outline"}
              onClick={() => setStatusFilter("disabled")}
            >
              {t("filters.disabled", { count: disabledCount })}
            </Button>
          </div>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        rows={filtered}
        getRowKey={(row) => row.id}
        caption={t("title")}
        emptyTitle={t("empty.title")}
        emptyDescription={t("empty.description")}
      />

      <CreateStaffDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={(reveal) => {
          setTempPasswordReveal(reveal);
          router.refresh();
        }}
      />

      <EditStaffDialog
        member={editingMember}
        currentUserId={currentUserId}
        open={Boolean(editingMember)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingMember(null);
            router.refresh();
          }
        }}
      />

      <ResetPasswordConfirmDialog
        member={resetMember}
        open={Boolean(resetMember)}
        onOpenChange={(open) => {
          if (!open) setResetMember(null);
        }}
        onSuccess={(reveal) => {
          setTempPasswordReveal(reveal);
          router.refresh();
        }}
      />

      <DisableStaffDialog
        member={disableMember}
        candidates={activeCandidates}
        open={Boolean(disableMember)}
        onOpenChange={(open) => {
          if (!open) {
            setDisableMember(null);
            router.refresh();
          }
        }}
      />

      <TemporaryPasswordDialog
        reveal={tempPasswordReveal}
        onClose={() => setTempPasswordReveal(null)}
      />
    </div>
  );
}
