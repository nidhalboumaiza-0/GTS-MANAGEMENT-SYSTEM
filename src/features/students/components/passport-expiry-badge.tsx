"use client";

import { AlertTriangle, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { PassportExpiryState } from "../types";

export function PassportExpiryBadge({
  state,
}: {
  state: PassportExpiryState;
}) {
  const t = useTranslations("students.passportWarning");
  if (state === "none" || state === "ok") return null;

  if (state === "expired") {
    return (
      <Badge tone="danger">
        <ShieldAlert className="size-3.5" aria-hidden="true" />
        <span>{t("expired")}</span>
      </Badge>
    );
  }

  return (
    <Badge tone="warning">
      <AlertTriangle className="size-3.5" aria-hidden="true" />
      <span>{t("expiringSoon")}</span>
    </Badge>
  );
}
