"use client";

import {
  Ban,
  CheckCircle2,
  Clock,
  Send,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { ApplicationStatus } from "../types";

export const APPLICATION_STATUS_CONFIG: Record<
  ApplicationStatus,
  { tone: NonNullable<BadgeProps["tone"]>; icon: LucideIcon }
> = {
  preparing: { tone: "warning", icon: Clock },
  submitted: { tone: "info", icon: Send },
  accepted: { tone: "success", icon: CheckCircle2 },
  refused: { tone: "danger", icon: XCircle },
  withdrawn: { tone: "neutral", icon: Ban },
};

export function ApplicationStatusBadge({
  status,
  className,
}: {
  status: ApplicationStatus;
  className?: string;
}) {
  const t = useTranslations("statuses.application");
  const { tone, icon: Icon } = APPLICATION_STATUS_CONFIG[status];
  return (
    <Badge tone={tone} className={className}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{t(status)}</span>
    </Badge>
  );
}
