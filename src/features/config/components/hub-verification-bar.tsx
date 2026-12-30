"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { markListVerifiedAction } from "../requirements-hub-actions";
import type { ListVerificationMeta } from "../requirements-hub-types";

export function VerificationBadge({
  meta,
  unverifiedLabelKey = "notVerifiedYet",
}: {
  meta: ListVerificationMeta | null;
  unverifiedLabelKey?: "notVerifiedYet" | "toConfirm";
}) {
  const t = useTranslations("config.hub");
  const format = useFormatter();
  if (meta?.verifiedAt) {
    const date = format.dateTime(new Date(meta.verifiedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" });
    return (
      <Badge tone="success" className="gap-1">
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{t("verifiedOnBy", { date, name: meta.verifiedByName ?? "—" })}</span>
      </Badge>
    );
  }
  return (
    <Badge tone="warning" className="gap-1">
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{t(unverifiedLabelKey)}</span>
    </Badge>
  );
}

export function VerificationBar({
  meta,
  listKind,
  countryId,
  levelId,
  visaTypeId,
  scholarshipId,
  unverifiedLabelKey = "notVerifiedYet",
}: {
  meta: ListVerificationMeta | null;
  listKind: "base" | "country_level" | "visa" | "scholarship";
  countryId?: string | null;
  levelId?: string | null;
  visaTypeId?: string | null;
  scholarshipId?: string | null;
  unverifiedLabelKey?: "notVerifiedYet" | "toConfirm";
}) {
  const t = useTranslations("config.hub");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();

  async function handleToggle(verified: boolean) {
    const res = await markListVerifiedAction({
      listKind,
      countryId: countryId ?? null,
      levelId: levelId ?? null,
      visaTypeId: visaTypeId ?? null,
      scholarshipId: scholarshipId ?? null,
      verified,
      locale,
    });
    if (!res.ok) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    toast({ title: t(verified ? "toasts.markedVerified" : "toasts.unmarkedVerified"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <VerificationBadge meta={meta} unverifiedLabelKey={unverifiedLabelKey} />
      <Button type="button" size="sm" variant={meta?.verifiedAt ? "ghost" : "outline"} onClick={() => void handleToggle(!meta?.verifiedAt)}>
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        <span>{t(meta?.verifiedAt ? "unmarkVerified" : "markVerified")}</span>
      </Button>
    </div>
  );
}
