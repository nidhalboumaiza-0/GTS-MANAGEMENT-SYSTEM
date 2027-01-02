"use client";

import { Eye, Lock, Pencil } from "lucide-react";
import { StudentAvatar } from "@/components/ui/avatar";
import { Badge, FileStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CountryLabel } from "@/components/ui/country-flag";
import type { DataTableColumn } from "@/components/ui/data-table";
import { Link } from "@/i18n/navigation";
import { buildStudentsHref } from "../search-filters";
import type { StudentListItem } from "../types";
import { PassportExpiryBadge } from "./passport-expiry-badge";
import { StudentStudyPathBadge } from "./student-study-path-badge";

function StudentNameCell({
  r,
  readOnlyLabel,
  formatPassport,
}: {
  r: StudentListItem;
  readOnlyLabel: string;
  formatPassport: (masked: string) => string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Link href={`/students/${r.id}`} className="mt-0.5 shrink-0 rounded-full">
        <StudentAvatar name={r.fullName} photoUrl={r.photoUrl} seed={r.id} size="sm" />
      </Link>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/students/${r.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
            {r.fullName}
          </Link>
          <Link href={buildStudentsHref({ studyPath: r.studyPath })} className="inline-flex">
            <StudentStudyPathBadge studyPath={r.studyPath} />
          </Link>
          {!r.canEdit ? (
            <Badge tone="neutral">
              <Lock className="size-3" aria-hidden="true" />
              <span>{readOnlyLabel}</span>
            </Badge>
          ) : null}
        </div>
        {r.nameAr ? <p className="w-fit text-start text-xs text-muted-foreground" dir="rtl">{r.nameAr}</p> : null}
        {r.maskedPassport ? (
          <p className="font-mono text-xs text-muted-foreground" dir="ltr">
            {formatPassport(r.maskedPassport)}
          </p>
        ) : null}
        <PassportExpiryBadge state={r.passportExpiryState} />
      </div>
    </div>
  );
}

function StudentRowActions({ r, viewLabel, editLabel }: { r: StudentListItem; viewLabel: string; editLabel: string }) {
  return (
    <div className="flex items-center gap-1 whitespace-nowrap">
      <Button asChild variant="outline" size="sm">
        <Link href={`/students/${r.id}`}>
          <Eye className="size-3.5" aria-hidden="true" />
          <span>{viewLabel}</span>
        </Link>
      </Button>
      {r.canEdit ? (
        <Button asChild variant="ghost" size="sm" aria-label={editLabel} title={editLabel} className="px-2">
          <Link href={`/students/${r.id}/edit`}>
            <Pencil className="size-3.5" aria-hidden="true" />
            <span className="sr-only">{editLabel}</span>
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

function buildCoreStudentColumns(
  t: (key: string, values?: Record<string, string>) => string,
): DataTableColumn<StudentListItem>[] {
  return [
    { key: "student", header: t("list.columns.student"), hideLabelOnMobile: true, cell: (r) => <StudentNameCell r={r} readOnlyLabel={t("list.readOnlyBadge")} formatPassport={(masked) => t("groups.passportMasked", { masked })} /> },
    { key: "country", header: t("list.columns.country"), cell: (r) => <Link href={buildStudentsHref({ countryCode: r.countryCode })} className="inline-flex items-center hover:text-primary hover:underline"><CountryLabel code={r.countryCode} name={r.countryName} size="sm" /></Link> },
    { key: "level", header: t("list.columns.level"), cell: (r) => <Link href={buildStudentsHref({ levelCode: r.levelCode })} className="hover:text-primary hover:underline">{r.levelName}</Link> },
    { key: "assignee", header: t("list.columns.assignedTo"), cell: (r) => <Link href={buildStudentsHref({ assignedTo: r.assignedToId })} className="hover:text-primary hover:underline">{r.assignedToName}</Link> },
    { key: "progress", header: t("list.columns.progress"), numeric: true, cell: (r) => <span className="font-medium tabular-nums">{r.validatedCount}/{r.requiredCount}</span> },
    { key: "status", header: t("list.columns.status"), cell: (r) => <FileStatusBadge status={r.status} /> },
    { key: "actions", header: t("list.columns.actions"), cell: (r) => <StudentRowActions r={r} viewLabel={t("actions.view")} editLabel={t("actions.edit")} /> },
  ];
}

export function buildStudentsColumns(p: {
  isAdmin: boolean;
  selectedIds: Set<string>;
  onToggleRow: (id: string) => void;
  t: (key: string, values?: Record<string, string>) => string;
}): DataTableColumn<StudentListItem>[] {
  const cols: DataTableColumn<StudentListItem>[] = [];
  if (p.isAdmin) {
    cols.push({
      key: "select",
      header: p.t("list.columns.select"),
      cell: (r) => (
        <input type="checkbox" checked={p.selectedIds.has(r.id)} aria-label={p.t("list.selectStudent", { name: r.fullName })} onChange={() => p.onToggleRow(r.id)} className="size-4 rounded-sm border-border-strong accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      ),
    });
  }
  return [...cols, ...buildCoreStudentColumns(p.t)];
}
