"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { BarChartCard, DonutChartCard } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryFlag, CountryLabel } from "@/components/ui/country-flag";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Pagination } from "@/components/ui/pagination";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import type { VisaScholarshipsStatsData } from "../types";
import { ChartPngButton } from "./chart-download-action";

const PAGE_SIZE = 8;

function buildScholarshipColumns(
  t: (k: string) => string,
  format: ReturnType<typeof useFormatter>,
  tab: "all" | "mine",
): DataTableColumn<VisaScholarshipsStatsData["scholarships"][number]>[] {
  return [
    { key: "name", header: t("visaScholarships.columns.scholarship"), cell: (r) => <Link href={buildStudentsHref({ tab, scholarshipId: r.scholarship_id })} className="font-medium text-primary hover:underline">{r.name}</Link> },
    { key: "country", header: t("visaScholarships.columns.country"), cell: (r) => (r.country_code ? <CountryLabel code={r.country_code} name={r.country_code.toUpperCase()} size="sm" /> : "—") },
    { key: "total", header: t("visaScholarships.columns.total"), numeric: true, cell: (r) => <Link href={buildStudentsHref({ tab, scholarshipId: r.scholarship_id })} className="font-semibold tabular-nums hover:text-primary hover:underline">{format.number(r.total_files)}</Link> },
    { key: "open", header: t("visaScholarships.columns.open"), numeric: true, cell: (r) => <Badge tone="neutral" className="tabular-nums">{format.number(r.open_count)}</Badge> },
    { key: "completed", header: t("visaScholarships.columns.completed"), numeric: true, cell: (r) => <Badge tone="success" className="tabular-nums">{format.number(r.completed_count)}</Badge> },
  ];
}

export function StatisticsVisaScholarshipsTab({ data, isAdmin }: { data: VisaScholarshipsStatsData; isAdmin: boolean }) {
  const t = useTranslations("statistics");
  const tStu = useTranslations("students");
  const format = useFormatter();
  const [page, setPage] = React.useState(1);
  const statusRef = React.useRef<HTMLElement>(null);
  const countryRef = React.useRef<HTMLElement>(null);
  const baseTab = isAdmin ? "all" : "mine";

  const totalPages = Math.max(1, Math.ceil(data.scholarships.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedScholarships = data.scholarships.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarChartCard
          figureRef={statusRef}
          title={t("visaScholarships.visaByStatus")}
          data={data.visa_by_status.map((v) => ({ id: v.status, label: tStu(`filters.fileStatusValues.${v.status}`), value: v.count, href: buildStudentsHref({ tab: baseTab, hasVisa: "yes", visaStatus: v.status }) }))}
          seriesLabel={t("visaScholarships.filesCount")}
          emptyText={t("empty")}
          action={<ChartPngButton figureRef={statusRef} filename="visa-by-status.png" />}
        />
        <DonutChartCard
          figureRef={countryRef}
          title={t("visaScholarships.visaByCountry")}
          data={data.visa_by_country.map((c) => ({ id: c.id, label: c.name, value: c.total_count, href: buildStudentsHref({ tab: baseTab, hasVisa: "yes", countryCode: c.code }), icon: <CountryFlag code={c.code} size="sm" /> }))}
          totalLabel={t("visaScholarships.filesCount")}
          emptyText={t("empty")}
          action={<ChartPngButton figureRef={countryRef} filename="visa-by-country.png" />}
        />
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">{t("visaScholarships.topScholarships")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {pagedScholarships.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <DataTable columns={buildScholarshipColumns(t, format, baseTab)} rows={pagedScholarships} getRowKey={(r) => r.scholarship_id} caption={t("visaScholarships.topScholarships")} />
          )}
          <Pagination page={safePage} totalPages={totalPages} totalItems={data.scholarships.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </CardContent>
      </Card>
    </div>
  );
}
