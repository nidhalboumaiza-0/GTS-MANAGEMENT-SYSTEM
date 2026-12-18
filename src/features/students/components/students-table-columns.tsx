"use client";

import { Eye, Lock, Pencil } from "lucide-react";
import { Badge, FileStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CountryLabel } from "@/components/ui/country-flag";
import type { DataTableColumn } from "@/components/ui/data-table";
import { Link } from "@/i18n/navigation";
import type { StudentListItem } from "../types";
import { PassportExpiryBadge } from "./passport-expiry-badge";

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
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/students/${r.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
          {r.fullName}
        </Link>
        {!r.canEdit ? (
          <Badge tone="neutral">
            <Lock className="size-3" aria-hidden="true" />
            <span>{readOnlyLabel}</span>
          </Badge>
        ) : null}
      </div>
      {r.nameAr ? <p className="text-xs text-muted-foreground" dir="rtl">{r.nameAr}</p> : null}
      {r.maskedPassport ? (
        <p className="font-mono text-xs text-muted-foreground" dir="ltr">
          {formatPassport(r.maskedPassport)}
        </p>
      ) : null}
      <PassportExpiryBadge state={r.passportExpiryState} />
    </div>
  );
}

function StudentRowActions({ r, viewLabel, editLabel }: { r: StudentListItem; viewLabel: string; editLabel: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button asChild variant="outline" size="sm">
        <Link href={`/students/${r.id}`}>
          <Eye className="size-3.5" aria-hidden="true" />
          <span>{viewLabel}</span>
        </Link>
      </Button>
      {r.canEdit ? (
        <Button asChild variant="ghost" size="sm">
          <Link href={`/students/${r.id}/edit`}>
            <Pencil className="size-3.5" aria-hidden="true" />
            <span>{editLabel}</span>
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

export function buildStudentsColumns(p: {
  isAdmin: boolean;
  selectedIds: Set<string>;
  onToggleRow: (id: string) => void;
  t: (key: string, values?: Record<string, string>) => string;
}): DataTableColumn<StudentListItem>[] {
  const { isAdmin, selectedIds, onToggleRow, t } = p;
  const cols: DataTableColumn<StudentListItem>[] = [];

  if (isAdmin) {
    cols.push({
      key: "select",
      header: t("list.columns.select"),
      cell: (r) => (
        <input type="checkbox" checked={selectedIds.has(r.id)} aria-label={t("list.selectStudent", { name: r.fullName })} onChange={() => onToggleRow(r.id)} className="size-4 rounded-sm border-border-strong accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      ),
    });
  }

  cols.push(
    {
      key: "student",
      header: t("list.columns.student"),
      hideLabelOnMobile: true,
      cell: (r) => (
        <StudentNameCell
          r={r}
          readOnlyLabel={t("list.readOnlyBadge")}
          formatPassport={(masked) => t("groups.passportMasked", { masked })}
        />
      ),
    },
    { key: "country", header: t("list.columns.country"), cell: (r) => <CountryLabel code={r.countryCode} name={r.countryName} size="sm" /> },
    { key: "level", header: t("list.columns.level"), cell: (r) => r.levelName },
    { key: "assignee", header: t("list.columns.assignedTo"), cell: (r) => r.assignedToName },
    { key: "progress", header: t("list.columns.progress"), numeric: true, cell: (r) => <span className="font-medium tabular-nums">{r.validatedCount}/{r.requiredCount}</span> },
    { key: "status", header: t("list.columns.status"), cell: (r) => <FileStatusBadge status={r.status} /> },
    { key: "actions", header: t("list.columns.actions"), cell: (r) => <StudentRowActions r={r} viewLabel={t("actions.view")} editLabel={t("actions.edit")} /> },
  );

  return cols;
}
