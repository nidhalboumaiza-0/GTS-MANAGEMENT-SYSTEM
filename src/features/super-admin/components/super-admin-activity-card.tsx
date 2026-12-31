"use client";

import { Activity } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { SuperAdminActivityRow } from "../types";

function ActivityItem({ row, showAgency }: { row: SuperAdminActivityRow; showAgency: boolean }) {
  const t = useTranslations("superAdmin.activity");
  const format = useFormatter();

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border/60 bg-surface-subtle/30 px-3 py-2.5 text-sm">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{row.action}</Badge>
          <span className="truncate text-xs font-medium text-foreground">{row.entity}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{row.actorName ?? t("systemActor")}</span>
          {showAgency ? (
            <Link href={`/super-admin/agencies/${row.agencyId}`} className="inline-flex items-center gap-1 hover:text-primary hover:underline">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.agencyColor }} aria-hidden="true" />
              <span className="truncate">{row.agencyName}</span>
            </Link>
          ) : null}
        </div>
      </div>
      <time className="shrink-0 text-xs tabular-nums text-muted-foreground" dateTime={row.createdAt}>
        {format.dateTime(new Date(row.createdAt), { dateStyle: "short", timeStyle: "short" })}
      </time>
    </li>
  );
}

export function SuperAdminActivityCard({
  rows,
  title,
  showAgency = true,
}: {
  rows: SuperAdminActivityRow[];
  title?: string;
  showAgency?: boolean;
}) {
  const t = useTranslations("superAdmin.activity");
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="size-4 text-primary" aria-hidden="true" />
          <span>{title ?? t("title")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            {rows.slice(0, 12).map((row) => <ActivityItem key={row.id} row={row} showAgency={showAgency} />)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
