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
import { ChangeRoleDialog } from "./change-role-dialog";
import { CreateStaffDialog } from "./create-staff-dialog";
import { DisableStaffDialog } from "./disable-staff-dialog";
import { EditStaffDialog } from "./edit-staff-dialog";
import { ResetPasswordConfirmDialog } from "./reset-password-dialog";
import { buildStaffColumns } from "./staff-columns";
import {
  TemporaryPasswordDialog,
  type TemporaryPasswordReveal,
} from "./temporary-password-dialog";

type StatusFilter = "all" | "active" | "disabled";

function StaffFiltersCard({
  query,
  onQueryChange,
  statusFilter,
  onStatusFilterChange,
  total,
  activeCount,
  disabledCount,
}: {
  query: string;
  onQueryChange: (val: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (val: StatusFilter) => void;
  total: number;
  activeCount: number;
  disabledCount: number;
}) {
  const t = useTranslations("staff");
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={t("filters.searchPlaceholder")}
            aria-label={t("filters.searchPlaceholder")}
          />
        </div>
        <div role="group" aria-label={t("filters.statusLabel")} className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant={statusFilter === "all" ? "default" : "outline"} onClick={() => onStatusFilterChange("all")}>
            {t("filters.all", { count: total })}
          </Button>
          <Button type="button" size="sm" variant={statusFilter === "active" ? "default" : "outline"} onClick={() => onStatusFilterChange("active")}>
            {t("filters.active", { count: activeCount })}
          </Button>
          <Button type="button" size="sm" variant={statusFilter === "disabled" ? "default" : "outline"} onClick={() => onStatusFilterChange("disabled")}>
            {t("filters.disabled", { count: disabledCount })}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function useStaffFilters(members: StaffMember[]) {
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const activeCount = React.useMemo(() => members.filter((m) => m.isActive).length, [members]);
  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter === "active" && !m.isActive) return false;
      if (statusFilter === "disabled" && m.isActive) return false;
      return !q || m.fullName.toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
    });
  }, [members, query, statusFilter]);

  return { query, setQuery, statusFilter, setStatusFilter, activeCount, filtered };
}

function StaffTableDialogs(p: {
  currentUserId: string;
  activeCandidates: Array<{ id: string; fullName: string; role: StaffMember["role"] }>;
  createOpen: boolean;
  editingMember: StaffMember | null;
  roleMember: StaffMember | null;
  resetMember: StaffMember | null;
  disableMember: StaffMember | null;
  tempPasswordReveal: TemporaryPasswordReveal | null;
  onCreateOpenChange: (open: boolean) => void;
  onCloseEdit: () => void;
  onCloseRole: () => void;
  onCloseReset: () => void;
  onCloseDisable: () => void;
  onReveal: (reveal: TemporaryPasswordReveal) => void;
  onCloseReveal: () => void;
}) {
  return (
    <>
      <CreateStaffDialog open={p.createOpen} onOpenChange={p.onCreateOpenChange} onSuccess={p.onReveal} />
      <EditStaffDialog member={p.editingMember} currentUserId={p.currentUserId} open={Boolean(p.editingMember)} onOpenChange={(o) => { if (!o) p.onCloseEdit(); }} />
      <ChangeRoleDialog member={p.roleMember} open={Boolean(p.roleMember)} onOpenChange={(o) => { if (!o) p.onCloseRole(); }} />
      <ResetPasswordConfirmDialog member={p.resetMember} open={Boolean(p.resetMember)} onOpenChange={(o) => { if (!o) p.onCloseReset(); }} onSuccess={p.onReveal} />
      <DisableStaffDialog member={p.disableMember} candidates={p.activeCandidates} open={Boolean(p.disableMember)} onOpenChange={(o) => { if (!o) p.onCloseDisable(); }} />
      <TemporaryPasswordDialog reveal={p.tempPasswordReveal} onClose={p.onCloseReveal} />
    </>
  );
}

function useStaffTableController(members: StaffMember[]) {
  const t = useTranslations("staff");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingMember, setEditingMember] = React.useState<StaffMember | null>(null);
  const [roleMember, setRoleMember] = React.useState<StaffMember | null>(null);
  const [resetMember, setResetMember] = React.useState<StaffMember | null>(null);
  const [disableMember, setDisableMember] = React.useState<StaffMember | null>(null);
  const [tempPasswordReveal, setTempPasswordReveal] =
    React.useState<TemporaryPasswordReveal | null>(null);
  const [enablingId, setEnablingId] = React.useState<string | null>(null);

  const activeCandidates = React.useMemo(
    () => members.filter((m) => m.isActive && m.id !== disableMember?.id).map((m) => ({ id: m.id, fullName: m.fullName, role: m.role })),
    [members, disableMember],
  );

  async function handleEnable(member: StaffMember) {
    setEnablingId(member.id);
    const res = await enableStaffAction({ staffId: member.id, locale });
    setEnablingId(null);
    if (res.errorKey) {
      toast({ title: t("errors.actionFailed"), description: t(`errors.${res.errorKey}`), tone: "danger" });
      return;
    }
    toast({ title: t("toasts.enabledTitle"), description: t("toasts.enabledDescription", { name: member.fullName }), tone: "success" });
    router.refresh();
  }

  return {
    router,
    createOpen,
    setCreateOpen,
    editingMember,
    setEditingMember,
    roleMember,
    setRoleMember,
    resetMember,
    setResetMember,
    disableMember,
    setDisableMember,
    tempPasswordReveal,
    setTempPasswordReveal,
    enablingId,
    activeCandidates,
    handleEnable,
  };
}

function StaffTableHeader({ title, subtitle, createLabel, onCreate }: { title: string; subtitle: string; createLabel: string; onCreate: () => void }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <Button type="button" onClick={onCreate}>
        <Plus className="size-4" aria-hidden="true" />
        <span>{createLabel}</span>
      </Button>
    </div>
  );
}

export function StaffTable({ members, currentUserId }: { members: StaffMember[]; currentUserId: string }) {
  const t = useTranslations("staff");
  const tAuth = useTranslations("auth");
  const filters = useStaffFilters(members);
  const ctrl = useStaffTableController(members);
  const columns = buildStaffColumns({
    currentUserId,
    enablingId: ctrl.enablingId,
    t,
    tAuth,
    onEdit: ctrl.setEditingMember,
    onChangeRole: ctrl.setRoleMember,
    onResetPassword: ctrl.setResetMember,
    onDisable: ctrl.setDisableMember,
    onEnable: ctrl.handleEnable,
  });

  return (
    <div className="space-y-6">
      <StaffTableHeader title={t("title")} subtitle={t("subtitle")} createLabel={t("actions.create")} onCreate={() => ctrl.setCreateOpen(true)} />
      <StaffFiltersCard
        query={filters.query}
        onQueryChange={filters.setQuery}
        statusFilter={filters.statusFilter}
        onStatusFilterChange={filters.setStatusFilter}
        total={members.length}
        activeCount={filters.activeCount}
        disabledCount={members.length - filters.activeCount}
      />
      <DataTable columns={columns} rows={filters.filtered} getRowKey={(row) => row.id} pageSize={20} caption={t("title")} emptyTitle={t("empty.title")} emptyDescription={t("empty.description")} />
      <StaffTableDialogs
        currentUserId={currentUserId}
        activeCandidates={ctrl.activeCandidates}
        createOpen={ctrl.createOpen}
        editingMember={ctrl.editingMember}
        roleMember={ctrl.roleMember}
        resetMember={ctrl.resetMember}
        disableMember={ctrl.disableMember}
        tempPasswordReveal={ctrl.tempPasswordReveal}
        onCreateOpenChange={ctrl.setCreateOpen}
        onCloseEdit={() => { ctrl.setEditingMember(null); ctrl.router.refresh(); }}
        onCloseRole={() => ctrl.setRoleMember(null)}
        onCloseReset={() => ctrl.setResetMember(null)}
        onCloseDisable={() => { ctrl.setDisableMember(null); ctrl.router.refresh(); }}
        onReveal={(r) => { ctrl.setTempPasswordReveal(r); ctrl.router.refresh(); }}
        onCloseReveal={() => ctrl.setTempPasswordReveal(null)}
      />
    </div>
  );
}
