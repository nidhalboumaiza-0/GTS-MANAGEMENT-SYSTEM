"use client";

import { Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { FileStatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import type { StaffMember, StaffStudentSummary } from "../types";

function OverviewMetrics({ member }: { member: StaffMember }) {
  const t = useTranslations("staff");
  const format = useFormatter();

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {t("detail.overview.createdAt")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm font-medium text-foreground tabular-nums">
          {format.dateTime(new Date(member.createdAt), {
            dateStyle: "medium",
            timeZone: "Africa/Tunis",
          })}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {t("detail.overview.passwordState")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm font-medium text-foreground">
          {member.mustChangePassword
            ? t("detail.overview.passwordPending")
            : t("detail.overview.passwordConfigured")}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {t("detail.overview.assignedStudents")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold text-foreground tabular-nums">
          {member.studentCount}
        </CardContent>
      </Card>
    </div>
  );
}

function AssignedStudentRow({ s }: { s: StaffStudentSummary }) {
  const format = useFormatter();
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-foreground">{s.fullName}</p>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {s.countryName ? <CountryLabel code={s.countryCode} name={s.countryName} size="sm" /> : null}
          {s.countryName && s.levelName ? <span aria-hidden="true">·</span> : null}
          {s.levelName ? <span>{s.levelName}</span> : null}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-muted-foreground tabular-nums">
          {format.dateTime(new Date(`${s.registeredOn}T12:00:00Z`), { dateStyle: "medium" })}
        </span>
        <FileStatusBadge status={s.status} />
      </div>
    </li>
  );
}

function AssignedStudentsCard({
  assignedStudents,
}: {
  assignedStudents: StaffStudentSummary[];
}) {
  const t = useTranslations("staff");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("detail.overview.studentsListTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        {assignedStudents.length === 0 ? (
          <EmptyState icon={<Users className="size-6" aria-hidden="true" />} title={t("detail.overview.noStudentsTitle")} description={t("detail.overview.noStudentsDescription")} />
        ) : (
          <ul className="divide-y divide-border">
            {assignedStudents.map((s) => (
              <AssignedStudentRow key={s.id} s={s} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function StaffOverviewTab({
  member,
  assignedStudents,
}: {
  member: StaffMember;
  assignedStudents: StaffStudentSummary[];
}) {
  return (
    <div className="space-y-4">
      <OverviewMetrics member={member} />
      <AssignedStudentsCard assignedStudents={assignedStudents} />
    </div>
  );
}
