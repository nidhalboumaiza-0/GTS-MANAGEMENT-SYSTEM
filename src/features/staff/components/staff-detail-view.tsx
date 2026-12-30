"use client";

import * as React from "react";
import { ArrowLeft, History, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  ActivityHistoryPanel,
  type ActivityHistoryResult,
} from "@/features/activity";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { enableStaffAction } from "../actions";
import type { StaffDetailData } from "../types";
import { ChangeRoleDialog } from "./change-role-dialog";
import { DisableStaffDialog } from "./disable-staff-dialog";
import { EditStaffDialog } from "./edit-staff-dialog";
import { ResetPasswordConfirmDialog } from "./reset-password-dialog";
import { StaffHeaderCard } from "./staff-header-card";
import { StaffOverviewTab } from "./staff-overview-tab";
import {
  TemporaryPasswordDialog,
  type TemporaryPasswordReveal,
} from "./temporary-password-dialog";

interface ActivityFiltersProp {
  action: string;
  studentId: string;
  fromDate: string;
  toDate: string;
}

function buildTabUrl(
  staffId: string,
  tab: "overview" | "history",
  filters: ActivityFiltersProp,
): string {
  const params = new URLSearchParams({ tab });
  if (tab === "history") {
    if (filters.action && filters.action !== "all") params.set("action", filters.action);
    if (filters.studentId) params.set("studentId", filters.studentId);
    if (filters.fromDate) params.set("from", filters.fromDate);
    if (filters.toDate) params.set("to", filters.toDate);
  }
  return `/staff/${staffId}?${params.toString()}`;
}

function StaffDetailDialogs(p: {
  member: StaffDetailData["member"];
  currentUserId: string;
  candidates: StaffDetailData["activeCandidates"];
  editOpen: boolean;
  roleOpen: boolean;
  resetOpen: boolean;
  disableOpen: boolean;
  tempPasswordReveal: TemporaryPasswordReveal | null;
  onEditOpenChange: (open: boolean) => void;
  onRoleOpenChange: (open: boolean) => void;
  onResetOpenChange: (open: boolean) => void;
  onDisableOpenChange: (open: boolean) => void;
  onReveal: (reveal: TemporaryPasswordReveal) => void;
  onCloseReveal: () => void;
}) {
  return (
    <>
      <EditStaffDialog member={p.member} currentUserId={p.currentUserId} open={p.editOpen} onOpenChange={p.onEditOpenChange} />
      <ChangeRoleDialog member={p.member} open={p.roleOpen} onOpenChange={p.onRoleOpenChange} />
      <ResetPasswordConfirmDialog member={p.member} open={p.resetOpen} onOpenChange={p.onResetOpenChange} onSuccess={p.onReveal} />
      <DisableStaffDialog member={p.member} candidates={p.candidates} open={p.disableOpen} onOpenChange={p.onDisableOpenChange} />
      <TemporaryPasswordDialog reveal={p.tempPasswordReveal} onClose={p.onCloseReveal} />
    </>
  );
}

type StaffDetailDialogKind = "edit" | "role" | "reset" | "disable" | null;

function useStaffDetailState(member: StaffDetailData["member"], initialTab: "overview" | "history", activityFilters: ActivityFiltersProp) {
  const t = useTranslations("staff");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [tabOverride, setTabOverride] = React.useState<{ forUrl: "overview" | "history"; value: "overview" | "history" } | null>(null);
  const [dialog, setDialog] = React.useState<StaffDetailDialogKind>(null);
  const [enabling, setEnabling] = React.useState(false);
  const [tempPasswordReveal, setTempPasswordReveal] = React.useState<TemporaryPasswordReveal | null>(null);

  const tab = tabOverride?.forUrl === initialTab ? tabOverride.value : initialTab;

  function handleTabChange(nextTab: string) {
    const resolved = nextTab === "history" ? "history" : "overview";
    setTabOverride({ forUrl: initialTab, value: resolved });
    router.replace(buildTabUrl(member.id, resolved, activityFilters), { scroll: false });
  }

  async function handleEnable() {
    setEnabling(true);
    const res = await enableStaffAction({ staffId: member.id, locale });
    setEnabling(false);
    if (res.errorKey) {
      toast({ title: t("errors.actionFailed"), description: t(`errors.${res.errorKey}`), tone: "danger" });
      return;
    }
    toast({ title: t("toasts.enabledTitle"), description: t("toasts.enabledDescription", { name: member.fullName }), tone: "success" });
    router.refresh();
  }

  return { tab, handleTabChange, dialog, setDialog, enabling, handleEnable, tempPasswordReveal, setTempPasswordReveal, router };
}

interface StaffDetailViewProps {
  detail: StaffDetailData;
  currentUserId: string;
  initialTab: "overview" | "history";
  activityData: ActivityHistoryResult;
  activityFilters: ActivityFiltersProp;
}

export function StaffDetailView({ detail, currentUserId, initialTab, activityData, activityFilters }: StaffDetailViewProps) {
  const t = useTranslations("staff");
  const { member, assignedStudents, activeCandidates } = detail;
  const s = useStaffDetailState(member, initialTab, activityFilters);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href="/staff">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          <span>{t("detail.backToList")}</span>
        </Link>
      </Button>
      <StaffHeaderCard member={member} isSelf={member.id === currentUserId} enabling={s.enabling} onEdit={() => s.setDialog("edit")} onChangeRole={() => s.setDialog("role")} onResetPassword={() => s.setDialog("reset")} onDisable={() => s.setDialog("disable")} onEnable={s.handleEnable} />
      <Tabs value={s.tab} onValueChange={s.handleTabChange}>
        <TabsList>
          <TabsTrigger value="overview"><Users className="size-4" aria-hidden="true" /><span>{t("detail.tabs.overview")}</span></TabsTrigger>
          <TabsTrigger value="history"><History className="size-4" aria-hidden="true" /><span>{t("detail.tabs.history")}</span></TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><StaffOverviewTab member={member} assignedStudents={assignedStudents} /></TabsContent>
        <TabsContent value="history"><ActivityHistoryPanel data={activityData} basePath={`/staff/${member.id}`} currentFilters={activityFilters} preservedParams={{ tab: "history" }} fixedActorId={member.id} /></TabsContent>
      </Tabs>
      <StaffDetailDialogs
        member={member}
        currentUserId={currentUserId}
        candidates={activeCandidates}
        editOpen={s.dialog === "edit"}
        roleOpen={s.dialog === "role"}
        resetOpen={s.dialog === "reset"}
        disableOpen={s.dialog === "disable"}
        tempPasswordReveal={s.tempPasswordReveal}
        onEditOpenChange={(o) => { s.setDialog(o ? "edit" : null); if (!o) s.router.refresh(); }}
        onRoleOpenChange={(o) => { s.setDialog(o ? "role" : null); }}
        onResetOpenChange={(o) => s.setDialog(o ? "reset" : null)}
        onDisableOpenChange={(o) => { s.setDialog(o ? "disable" : null); if (!o) s.router.refresh(); }}
        onReveal={(r) => { s.setTempPasswordReveal(r); s.router.refresh(); }}
        onCloseReveal={() => s.setTempPasswordReveal(null)}
      />
    </div>
  );
}
