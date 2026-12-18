"use client";

import {
  ArrowRight,
  Briefcase,
  CreditCard,
  ExternalLink,
  FileText,
  KeyRound,
  Settings,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type {
  FormattedActivityChange,
  FormattedActivityEntry,
} from "../format-activity";
import type { ActivityLogItem } from "../types";

const AUTH_ACTIONS = new Set([
  "sign_in",
  "sign_out",
  "password_changed",
  "password_reset",
  "student_credentials_set",
  "student_credentials_changed",
  "student_credentials_viewed",
]);
const DOC_EXTRA_ACTIONS = new Set(["file_download", "file_view"]);

function renderEntityIcon(entity: string) {
  switch (entity) {
    case "student_credentials":
      return <KeyRound className="size-4" aria-hidden="true" />;
    case "application_fees":
    case "student_payments":
      return <CreditCard className="size-4" aria-hidden="true" />;
    case "applications":
      return <Briefcase className="size-4" aria-hidden="true" />;
    case "profiles":
      return <UserCheck className="size-4" aria-hidden="true" />;
    case "students":
      return <Users className="size-4" aria-hidden="true" />;
    case "student_documents":
    case "document_files":
      return <FileText className="size-4" aria-hidden="true" />;
    default:
      return null;
  }
}

function CategoryIcon({ action, entity }: { action: string; entity: string }) {
  if (AUTH_ACTIONS.has(action)) return <KeyRound className="size-4" aria-hidden="true" />;
  const entityIcon = renderEntityIcon(entity);
  if (entityIcon) return entityIcon;
  if (DOC_EXTRA_ACTIONS.has(action) || action.startsWith("document_")) {
    return <FileText className="size-4" aria-hidden="true" />;
  }
  return action.startsWith("fee_receipt_")
    ? <CreditCard className="size-4" aria-hidden="true" />
    : <Settings className="size-4" aria-hidden="true" />;
}

function EventChangesChips({ changes }: { changes: FormattedActivityChange[] }) {
  if (changes.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {changes.map((ch) => (
        <span
          key={ch.field}
          className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-control border border-border bg-muted/50 px-2.5 py-1 text-xs text-foreground"
        >
          <span className="font-medium text-muted-foreground">{ch.field}:</span>
          <span className="truncate">{ch.before}</span>
          <ArrowRight
            className="size-3 shrink-0 text-muted-foreground rtl:rotate-180"
            aria-hidden="true"
          />
          <span className="truncate font-medium">{ch.after}</span>
        </span>
      ))}
    </div>
  );
}

function EventFooterMeta({
  actionLabel,
  item,
  itemHref,
  itemLabel,
}: {
  actionLabel: string;
  item: ActivityLogItem;
  itemHref: string | null;
  itemLabel: string | null;
}) {
  const t = useTranslations("activity");
  const universityId = typeof item.details.university_id === "string" ? item.details.university_id : null;
  const universityName = typeof item.details.university_name === "string" ? item.details.university_name : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone="neutral">{actionLabel}</Badge>
      {item.details.by_ai === true ? (
        <Badge tone="info">
          <Sparkles className="size-3" aria-hidden="true" />
          <span>{t("fallbacks.aiActor")}</span>
        </Badge>
      ) : item.actor_id && item.actor_name ? (
        <Link href={`/staff/${item.actor_id}`} className="inline-flex min-h-touch items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-primary hover:underline sm:min-h-0">
          <span>{item.actor_name}</span>
        </Link>
      ) : null}
      {itemHref && itemLabel ? (
        <Link
          href={itemHref}
          className="inline-flex min-h-touch items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          <span>{itemLabel}</span>
          <ExternalLink className="size-3 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      ) : itemLabel ? (
        <span className="text-xs text-muted-foreground">{itemLabel}</span>
      ) : null}
      {universityId && universityName ? (
        <Link href={`/universities/${universityId}`} className="inline-flex min-h-touch items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline sm:min-h-0">
          <span>{universityName}</span>
          <ExternalLink className="size-3 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

function EventSummaryHeadline({
  summary,
  inlineTransition,
}: {
  summary: string;
  inlineTransition?: { before: string; after: string };
}) {
  return (
    <p className="text-sm font-medium text-foreground">
      {summary}
      {inlineTransition ? (
        <span className="ms-1.5 inline-flex flex-wrap items-center gap-1.5 font-semibold text-primary">
          <span>{inlineTransition.before}</span>
          <ArrowRight className="inline size-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
          <span>{inlineTransition.after}</span>
        </span>
      ) : null}
    </p>
  );
}

export function ActivityEventCard({
  item,
  formatted,
  actionLabel,
}: {
  item: ActivityLogItem;
  formatted: FormattedActivityEntry;
  actionLabel: string;
}) {
  const format = useFormatter();

  return (
    <li>
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-control bg-muted text-foreground">
                <CategoryIcon action={item.action} entity={item.entity} />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <EventSummaryHeadline summary={formatted.summary} inlineTransition={formatted.inlineTransition} />
                <EventChangesChips changes={formatted.changes} />
                <EventFooterMeta actionLabel={actionLabel} item={item} itemHref={formatted.itemHref} itemLabel={formatted.itemLabel} />
              </div>
            </div>
            <time dateTime={item.created_at} className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {format.dateTime(new Date(item.created_at), {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Africa/Tunis",
              })}
            </time>
          </div>
        </CardContent>
      </Card>
    </li>
  );
}
