"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { updateApplicationStatusAction } from "../actions";
import { APPLICATION_STATUSES } from "../schemas";
import type { ApplicationListItem, ApplicationStatus } from "../types";
import { ApplicationStatusBadge } from "./application-status-badge";

export function ApplicationStatusSelect({ app }: { app: ApplicationListItem }) {
  const t = useTranslations("applications");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  async function handleStatusChange(nextStatus: ApplicationStatus) {
    if (nextStatus === app.status) return;
    setBusy(true);
    const res = await updateApplicationStatusAction({ applicationId: app.id, status: nextStatus, locale });
    setBusy(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.statusUpdated"), tone: "success" });
    router.refresh();
  }

  return (
    <Select value={app.status} disabled={busy} onValueChange={(v) => void handleStatusChange(v as ApplicationStatus)}>
      <SelectTrigger aria-label={t("fields.statusFor", { university: app.universityName })} className="w-auto text-xs font-medium sm:min-h-control-sm">
        <SelectValue>{t("actions.changeStatus")}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {APPLICATION_STATUSES.map((st) => <SelectItem key={st} value={st}><ApplicationStatusBadge status={st} /></SelectItem>)}
      </SelectContent>
    </Select>
  );
}
