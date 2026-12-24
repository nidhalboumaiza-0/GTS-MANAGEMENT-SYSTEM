"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  Archive,
  CheckCircle2,
  CircleDashed,
  FileCheck2,
  FileText,
  FolderOpen,
  Inbox,
  Languages,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-badge border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "border-border bg-surface-subtle text-muted-foreground",
        info: "border-info-border bg-info-bg text-info-fg",
        success: "border-success-border bg-success-bg text-success-fg",
        warning: "border-warning-border bg-warning-bg text-warning-fg",
        danger: "border-danger-border bg-danger-bg text-danger-fg",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export type BadgeProps = React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants>;

export function Badge({
  className,
  tone = "neutral",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ tone }), className)}
      {...props}
    >
      {children}
    </span>
  );
}

export type DocumentStatus =
  | "missing"
  | "received"
  | "to_translate"
  | "translated"
  | "validated"
  | "rejected";

export type FileStatus = "open" | "completed" | "archived";

export const DOCUMENT_STATUS_CONFIG: Record<
  DocumentStatus,
  { tone: NonNullable<BadgeProps["tone"]>; icon: LucideIcon }
> = {
  missing: { tone: "neutral", icon: CircleDashed },
  received: { tone: "info", icon: Inbox },
  to_translate: { tone: "warning", icon: Languages },
  translated: { tone: "info", icon: FileText },
  validated: { tone: "success", icon: CheckCircle2 },
  rejected: { tone: "danger", icon: XCircle },
};

const fileStatusConfig: Record<
  FileStatus,
  { tone: NonNullable<BadgeProps["tone"]>; icon: LucideIcon }
> = {
  open: { tone: "info", icon: FolderOpen },
  completed: { tone: "success", icon: FileCheck2 },
  archived: { tone: "neutral", icon: Archive },
};

export function DocumentStatusBadge({
  status,
  className,
}: {
  status: DocumentStatus;
  className?: string;
}) {
  const t = useTranslations("statuses.document");
  const { tone, icon: Icon } = DOCUMENT_STATUS_CONFIG[status];

  return (
    <Badge tone={tone} className={className}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{t(status)}</span>
    </Badge>
  );
}

export function FileStatusBadge({
  status,
  className,
}: {
  status: FileStatus;
  className?: string;
}) {
  const t = useTranslations("statuses.file");
  const { tone, icon: Icon } = fileStatusConfig[status];

  return (
    <Badge tone={tone} className={className}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{t(status)}</span>
    </Badge>
  );
}
