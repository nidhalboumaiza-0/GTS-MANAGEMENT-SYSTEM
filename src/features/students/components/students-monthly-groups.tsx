"use client";

import { Calendar } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Link, useRouter } from "@/i18n/navigation";
import type { StudentListItem, StudentMonthCount } from "../types";
import { useRememberStudentsListUrl } from "./use-students-return-url";

interface MonthGroup {
  monthKey: string;
  items: StudentListItem[];
}

function groupStudentsByMonth(items: StudentListItem[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  const byKey = new Map<string, MonthGroup>();
  for (const item of items) {
    const monthKey = item.registeredOn.slice(0, 7);
    let group = byKey.get(monthKey);
    if (!group) {
      group = { monthKey, items: [] };
      byKey.set(monthKey, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}

function parseMonthKey(monthKey: string): { year: number; month: number } | null {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number.parseInt(yearStr ?? "", 10);
  const month = Number.parseInt(monthStr ?? "", 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  return { year, month };
}

function formatMonthHeading(monthKey: string, format: ReturnType<typeof useFormatter>): string {
  const parts = parseMonthKey(monthKey);
  if (!parts) return monthKey;
  return format.dateTime(new Date(Date.UTC(parts.year, parts.month - 1, 1)), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function StudentsMonthlyGroups({
  items,
  monthCounts,
  columns,
}: {
  items: StudentListItem[];
  monthCounts: StudentMonthCount[];
  columns: DataTableColumn<StudentListItem>[];
}) {
  const t = useTranslations("students");
  const format = useFormatter();
  const router = useRouter();
  const saveScroll = useRememberStudentsListUrl();
  const countByMonth = new Map(monthCounts.map((mc) => [mc.month, mc.count]));
  const groups = groupStudentsByMonth(items);

  return (
    <div className="space-y-6">
      {groups.map((group) => {
        const heading = formatMonthHeading(group.monthKey, format);
        const parts = parseMonthKey(group.monthKey);
        const regHref = parts ? `/students/registrations?year=${parts.year}&month=${parts.month}` : "/students/registrations";
        const totalForMonth = countByMonth.get(group.monthKey) ?? group.items.length;
        return (
          <section key={group.monthKey} aria-label={heading} className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
              <Link href={regHref} className="flex items-center gap-2 hover:text-primary hover:underline">
                <Calendar className="size-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold capitalize text-foreground">{heading}</h2>
              </Link>
              <Link href={regHref} className="rounded-badge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Badge tone="neutral" className="tabular-nums hover:opacity-85">
                  {t("groups.monthCount", { count: totalForMonth })}
                </Badge>
              </Link>
            </div>
            <DataTable
              columns={columns}
              rows={group.items}
              getRowKey={(r) => r.id}
              onRowClick={(r) => { saveScroll(); router.push(`/students/${r.id}`); }}
              caption={heading}
            />
          </section>
        );
      })}
    </div>
  );
}
