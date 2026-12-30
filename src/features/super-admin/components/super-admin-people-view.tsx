"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { SuperAdminPersonRow } from "../queries";
import { CreateDirectorDialog } from "./create-director-dialog";

export function SuperAdminPeopleView({
  titleKey,
  subtitleKey,
  rows,
  showCreateDirector = false,
}: {
  titleKey: "directors" | "employees";
  subtitleKey: "directors" | "employees";
  rows: SuperAdminPersonRow[];
  showCreateDirector?: boolean;
}) {
  const t = useTranslations("superAdmin");
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t(`${titleKey}.title`)}</h1>
          <p className="text-sm text-muted-foreground">{t(`${subtitleKey}.subtitle`)}</p>
        </div>
        {showCreateDirector ? <CreateDirectorDialog /> : null}
      </div>
      <Card>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{t("common.empty")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-6">
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-medium text-foreground">{p.fullName}</p>
                    <Link href={`/super-admin/agencies/${p.agencyId}`} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary hover:underline">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.agencyColor }} aria-hidden="true" />
                      <span>{p.agencyName}</span>
                    </Link>
                  </div>
                  <Badge tone={p.isActive ? "success" : "neutral"}>{t(p.isActive ? "badges.active" : "badges.inactive")}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
