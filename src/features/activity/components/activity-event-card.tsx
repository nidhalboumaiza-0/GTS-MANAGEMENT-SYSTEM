"use client";

import {
  ArrowRight,
  ExternalLink,
  FileText,
  KeyRound,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";
import { useFormatter } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { FormattedActivityEntry } from "../format-activity";
import type { ActivityLogItem } from "../types";

function CategoryIcon({
  action,
  entity,
}: {
  action: string;
  entity: string;
}) {
  if (
    action === "sign_in" ||
    action === "sign_out" ||
    action === "password_changed" ||
    action === "password_reset"
  ) {
    return <KeyRound className="size-4" aria-hidden="true" />;
  }
  if (entity === "profiles" || action.startsWith("staff_")) {
    return <UserCheck className="size-4" aria-hidden="true" />;
  }
  if (entity === "students" || action.startsWith("student_")) {
    return <Users className="size-4" aria-hidden="true" />;
  }
  if (
    entity === "student_documents" ||
    entity === "document_files" ||
    action.startsWith("document_") ||
    action === "file_download" ||
    action === "file_view"
  ) {
    return <FileText className="size-4" aria-hidden="true" />;
  }
  return <Settings className="size-4" aria-hidden="true" />;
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
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-foreground">
                    {formatted.summary}
                    {formatted.inlineTransition ? (
                      <span className="ms-1.5 inline-flex flex-wrap items-center gap-1.5 font-semibold text-primary">
                        <span>{formatted.inlineTransition.before}</span>
                        <ArrowRight
                          className="inline size-3.5 shrink-0 rtl:rotate-180"
                          aria-hidden="true"
                        />
                        <span>{formatted.inlineTransition.after}</span>
                      </span>
                    ) : null}
                  </p>
                </div>

                {formatted.changes.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {formatted.changes.map((ch) => (
                      <span
                        key={ch.field}
                        className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-control border border-border bg-muted/50 px-2.5 py-1 text-xs text-foreground"
                      >
                        <span className="font-medium text-muted-foreground">
                          {ch.field}:
                        </span>
                        <span className="truncate">{ch.before}</span>
                        <ArrowRight
                          className="size-3 shrink-0 text-muted-foreground rtl:rotate-180"
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium">{ch.after}</span>
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{actionLabel}</Badge>
                  {formatted.itemHref && formatted.itemLabel ? (
                    <Link
                      href={formatted.itemHref}
                      className="inline-flex min-h-touch items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline sm:min-h-0"
                    >
                      <span>{formatted.itemLabel}</span>
                      <ExternalLink
                        className="size-3 shrink-0 rtl:-scale-x-100"
                        aria-hidden="true"
                      />
                    </Link>
                  ) : formatted.itemLabel ? (
                    <span className="text-xs text-muted-foreground">
                      {formatted.itemLabel}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <time
              dateTime={item.created_at}
              className="shrink-0 text-xs text-muted-foreground tabular-nums"
            >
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
