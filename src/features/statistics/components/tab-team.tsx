"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HeatmapChartCard } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Pagination } from "@/components/ui/pagination";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import type { TeamStatsData } from "../types";
import { ChartPngButton } from "./chart-download-action";

const PAGE_SIZE = 10;

function buildTeamColumns(
  t: (k: string, v?: Record<string, string | number>) => string,
  format: ReturnType<typeof useFormatter>,
): DataTableColumn<TeamStatsData["members"][number]>[] {
  return [
    { key: "name", header: t("team.columns.staff"), cell: (r) => <span className="inline-flex items-center gap-2"><Link href={`/staff/${r.staff_id}`} className="font-medium text-primary hover:underline">{r.full_name}</Link>{!r.is_active ? <Badge tone="neutral">{t("team.inactive")}</Badge> : null}</span> },
    { key: "students", header: t("team.columns.students"), numeric: true, cell: (r) => <Link href={buildStudentsHref({ assignedTo: r.staff_id })} className="font-semibold tabular-nums text-foreground hover:text-primary hover:underline">{format.number(r.students_count)}</Link> },
    { key: "completed", header: t("team.columns.completed"), numeric: true, cell: (r) => <Link href={buildStudentsHref({ assignedTo: r.staff_id, status: "completed" })} className="tabular-nums hover:text-primary hover:underline">{format.number(r.completed_files)}</Link> },
    { key: "avgDays", header: t("team.columns.avgDays"), numeric: true, cell: (r) => <span className="tabular-nums">{t("daysValue", { days: format.number(r.avg_complete_days) })}</span> },
    { key: "apps", header: t("team.columns.applications"), numeric: true, cell: (r) => <span className="tabular-nums">{format.number(r.applications_sent)}</span> },
    { key: "docs", header: t("team.columns.validatedDocs"), numeric: true, cell: (r) => <span className="tabular-nums">{format.number(r.docs_validated)}</span> },
  ];
}

export function StatisticsTeamTab({ data }: { data: TeamStatsData }) {
  const t = useTranslations("statistics");
  const format = useFormatter();
  const [page, setPage] = React.useState(1);
  const heatmapRef = React.useRef<HTMLElement>(null);

  const dayLabels = [t("days.mon"), t("days.tue"), t("days.wed"), t("days.thu"), t("days.fri"), t("days.sat"), t("days.sun")];
  const totalPages = Math.max(1, Math.ceil(data.members.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = data.members.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const cells = data.heatmap.map((h) => ({ dayIndex: h.day_index, hour: h.hour, count: h.count }));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle className="text-base">{t("team.tableTitle")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <DataTable columns={buildTeamColumns(t, format)} rows={rows} getRowKey={(r) => r.staff_id} caption={t("team.tableTitle")} />
          <Pagination page={safePage} totalPages={totalPages} totalItems={data.members.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </CardContent>
      </Card>
      <HeatmapChartCard
        figureRef={heatmapRef}
        title={t("team.heatmapTitle")}
        dayLabels={dayLabels}
        cells={cells}
        emptyText={t("empty")}
        action={<ChartPngButton figureRef={heatmapRef} filename="team-activity-heatmap.png" />}
      />
    </div>
  );
}
