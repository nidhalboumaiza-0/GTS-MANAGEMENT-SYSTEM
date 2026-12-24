"use client";

import {
  ArrowRight,
  Briefcase,
  CreditCard,
  FileText,
  KeyRound,
  Settings,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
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

function EventChanges({ changes }: { changes: FormattedActivityChange[] }) {
  if (changes.length === 0) return null;
  return (
    <ul className="space-y-0.5 text-xs text-muted-foreground">
      {changes.map((ch) => (
        <li key={ch.field} className="flex flex-wrap items-center gap-x-1.5">
          <span>{ch.field}:</span>
          <span>{ch.before}</span>
          <ArrowRight className="size-3 shrink-0 rtl:rotate-180" aria-hidden="true" />
          <span className="font-medium text-foreground">{ch.after}</span>
        </li>
      ))}
    </ul>
  );
}

function MetaLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="inline-flex min-h-touch items-center font-medium text-primary underline-offset-4 hover:underline sm:min-h-0">
      {children}
    </Link>
  );
}

function readText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Links to what the event is about, without repeating the page the reader is already on. */
function EventLinks({ item, formatted, showActor, showItem }: { item: ActivityLogItem; formatted: FormattedActivityEntry; showActor: boolean; showItem: boolean }) {
  const t = useTranslations("activity");
  const universityId = readText(item.details.university_id);
  const universityName = readText(item.details.university_name);
  const isByAi = item.details.by_ai === true;
  const { itemHref, itemLabel } = formatted;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-muted-foreground empty:hidden">
      {isByAi ? <span className="inline-flex items-center gap-1"><Sparkles className="size-3" aria-hidden="true" /><span>{t("fallbacks.aiActor")}</span></span> : null}
      {showActor && !isByAi && item.actor_id && item.actor_name ? <MetaLink href={`/staff/${item.actor_id}`}>{item.actor_name}</MetaLink> : null}
      {showItem && itemLabel ? (itemHref ? <MetaLink href={itemHref}>{itemLabel}</MetaLink> : <span>{itemLabel}</span>) : null}
      {universityId && universityName ? <MetaLink href={`/universities/${universityId}`}>{universityName}</MetaLink> : null}
    </div>
  );
}

function EventSentence({ formatted }: { formatted: FormattedActivityEntry }) {
  const transition = formatted.inlineTransition;
  return (
    <p className="text-sm text-foreground">
      {formatted.summary}
      {transition ? (
        <span className="ms-1.5 inline-flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground">{transition.before}</span>
          <ArrowRight className="inline size-3.5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
          <span className="font-semibold">{transition.after}</span>
        </span>
      ) : null}
    </p>
  );
}

/** One thing that happened: what, then the details, with the time at the end of the line. */
export function ActivityEventRow({
  item,
  formatted,
  actionLabel,
  showActor,
  showItem,
}: {
  item: ActivityLogItem;
  formatted: FormattedActivityEntry;
  actionLabel: string;
  showActor: boolean;
  showItem: boolean;
}) {
  const format = useFormatter();
  return (
    <li className="flex items-start gap-3 px-4 py-3 sm:px-6">
      <span title={actionLabel} className="flex size-8 shrink-0 items-center justify-center rounded-control bg-muted text-muted-foreground">
        <CategoryIcon action={item.action} entity={item.entity} />
      </span>
      <div className="min-w-0 flex-1 space-y-1 pt-1.5">
        <EventSentence formatted={formatted} />
        <EventChanges changes={formatted.changes} />
        <EventLinks item={item} formatted={formatted} showActor={showActor} showItem={showItem} />
      </div>
      <time dateTime={item.created_at} className="shrink-0 pt-2 text-xs tabular-nums text-muted-foreground">
        {format.dateTime(new Date(item.created_at), { timeStyle: "short", timeZone: "Africa/Tunis" })}
      </time>
    </li>
  );
}
