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
import { DisableStaffDialog } from "./disable-staff-dialog";
import { EditStaffDialog } from "./edit-staff-dialog";
import { ResetPasswordConfirmDialog } from "./reset-password-dialog";
import { StaffHeaderCard } from "./staff-header-card";
import { StaffOverviewTab } from "./staff-overview-tab";
import {
  TemporaryPasswordDialog,
  type TemporaryPasswordReveal,
} from "./temporary-password-dialog";

interface StaffDetailViewProps {
  detail: StaffDetailData;
  currentUserId: string;
  initialTab: "overview" | "history";
  activityData: ActivityHistoryResult;
  activityFilters: {
    action: string;
    studentId: string;
    fromDate: string;
    toDate: string;
  };
}

export function StaffDetailView({
  detail,
  currentUserId,
  initialTab,
  activityData,
  activityFilters,
}: StaffDetailViewProps) {
  const t = useTranslations("staff");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();

  const [tabOverride, setTabOverride] = React.useState<{
    forUrl: "overview" | "history";
    value: "overview" | "history";
  } | null>(null);
  const tab =
    tabOverride && tabOverride.forUrl === initialTab
      ? tabOverride.value
      : initialTab;

  const [editOpen, setEditOpen] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [disableOpen, setDisableOpen] = React.useState(false);
  const [enabling, setEnabling] = React.useState(false);
  const [tempPasswordReveal, setTempPasswordReveal] =
    React.useState<TemporaryPasswordReveal | null>(null);

  const { member, assignedStudents, activeCandidates } = detail;
  const isSelf = member.id === currentUserId;

  function handleTabChange(nextTab: string) {
    const resolved = nextTab === "history" ? "history" : "overview";
    setTabOverride({ forUrl: initialTab, value: resolved });
    const params = new URLSearchParams();
    params.set("tab", resolved);
    if (resolved === "history") {
      if (activityFilters.action && activityFilters.action !== "all") {
        params.set("action", activityFilters.action);
      }
      if (activityFilters.studentId) {
        params.set("studentId", activityFilters.studentId);
      }
      if (activityFilters.fromDate) {
        params.set("from", activityFilters.fromDate);
      }
      if (activityFilters.toDate) {
        params.set("to", activityFilters.toDate);
      }
    }
    router.replace(`/staff/${member.id}?${params.toString()}`, {
      scroll: false,
    });
  }

  async function handleEnable() {
    setEnabling(true);
    const res = await enableStaffAction({ staffId: member.id, locale });
    setEnabling(false);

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

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/staff">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t("detail.backToList")}</span>
          </Link>
        </Button>
      </div>

      <StaffHeaderCard
        member={member}
        isSelf={isSelf}
        enabling={enabling}
        onEdit={() => setEditOpen(true)}
        onResetPassword={() => setResetOpen(true)}
        onDisable={() => setDisableOpen(true)}
        onEnable={handleEnable}
      />

      <Tabs value={tab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="overview">
            <Users className="size-4" aria-hidden="true" />
            <span>{t("detail.tabs.overview")}</span>
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="size-4" aria-hidden="true" />
            <span>{t("detail.tabs.history")}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <StaffOverviewTab
            member={member}
            assignedStudents={assignedStudents}
          />
        </TabsContent>

        <TabsContent value="history">
          <ActivityHistoryPanel
            data={activityData}
            basePath={`/staff/${member.id}`}
            currentFilters={activityFilters}
            preservedParams={{ tab: "history" }}
          />
        </TabsContent>
      </Tabs>

      <EditStaffDialog
        member={member}
        currentUserId={currentUserId}
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) router.refresh();
        }}
      />

      <ResetPasswordConfirmDialog
        member={member}
        open={resetOpen}
        onOpenChange={setResetOpen}
        onSuccess={(reveal) => {
          setTempPasswordReveal(reveal);
          router.refresh();
        }}
      />

      <DisableStaffDialog
        member={member}
        candidates={activeCandidates}
        open={disableOpen}
        onOpenChange={(open) => {
          setDisableOpen(open);
          if (!open) router.refresh();
        }}
      />

      <TemporaryPasswordDialog
        reveal={tempPasswordReveal}
        onClose={() => setTempPasswordReveal(null)}
      />
    </div>
  );
}
