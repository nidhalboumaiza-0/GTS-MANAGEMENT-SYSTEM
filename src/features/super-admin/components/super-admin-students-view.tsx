"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { SuperAdminStudentRow } from "../queries";

export function SuperAdminStudentsView({ rows }: { rows: SuperAdminStudentRow[] }) {
  const t = useTranslations("superAdmin");
  const format = useFormatter();
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("students.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("students.subtitle")}</p>
      </div>
      <Card>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{t("common.empty")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-6">
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-medium text-foreground">{`${s.firstName} ${s.lastName}`}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Link href={`/super-admin/agencies/${s.agencyId}`} className="inline-flex items-center gap-1 hover:text-primary hover:underline">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.agencyColor }} aria-hidden="true" />
                        <span>{s.agencyName}</span>
                      </Link>
                      {s.assignedToName ? <span>• {s.assignedToName}</span> : null}
                      <span>• {format.dateTime(new Date(`${s.registeredOn}T12:00:00Z`), { dateStyle: "medium" })}</span>
                    </div>
                  </div>
                  <Badge tone="neutral">{s.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
