"use client";

import { Award, Building2, Compass, FileCheck2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartWrapper } from "@/components/ui/chart-wrapper";
import { CountryFlag } from "@/components/ui/country-flag";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import type { AdminDashboardData } from "../types";
import { ClickableChartBars, formatYearMonth, type ClickableBarDatum } from "./dashboard-charts";

function ApplicationsStatusCard({ data }: { data: AdminDashboardData["applications"]["by_status"] }) {
  const t = useTranslations("dashboard");
  const tStu = useTranslations("students");
  const format = useFormatter();

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileCheck2 className="size-4 text-primary" aria-hidden="true" />
          <span>{t("applications.byStatus")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("empty.chart")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.map((row) => (
              <li key={row.status} className="py-2 first:pt-0 last:pb-0">
                <Link
                  href={buildStudentsHref({ appStatus: row.status })}
                  className="flex items-center justify-between gap-2 rounded-control px-1 py-1 hover:bg-muted/60"
                >
                  <span className="text-sm font-medium text-foreground">
                    {tStu(`filters.appStatusValues.${row.status}`)}
                  </span>
                  <span className="inline-flex items-center gap-2 tabular-nums">
                    <span className="text-xs text-muted-foreground">
                      {t("applications.appsCount", { count: row.applications_count })}
                    </span>
                    <Badge tone="neutral">{format.number(row.students_count)}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function TopUniversitiesCard({ data }: { data: AdminDashboardData["applications"]["by_university"] }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Building2 className="size-4 text-primary" aria-hidden="true" />
          <span>{t("applications.topUniversities")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("empty.chart")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.map((row) => (
              <li key={row.university_id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Link href={buildStudentsHref({ countryCode: row.country_code })} aria-label={row.country_code.toUpperCase()} className="shrink-0 rounded-sm hover:opacity-80">
                    <CountryFlag code={row.country_code} size="sm" />
                  </Link>
                  <Link href={`/universities/${row.university_id}`} className="truncate text-sm font-medium text-foreground hover:text-primary hover:underline">
                    {row.university_name}
                  </Link>
                </span>
                <Link href={buildStudentsHref({ universityId: row.university_id })} className="inline-flex shrink-0 items-center gap-2 tabular-nums hover:opacity-85">
                  <span className="text-xs text-muted-foreground">
                    {t("applications.appsCount", { count: row.applications_count })}
                  </span>
                  <Badge tone="neutral">{format.number(row.students_count)}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function StudyFieldsCard({ fields }: { fields: AdminDashboardData["applications"]["most_used_fields"] }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Compass className="size-4 text-primary" aria-hidden="true" />
          <span>{t("applications.topFields")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {fields.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("empty.chart")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {fields.map((row) => (
              <li key={row.field_id} className="py-2 first:pt-0 last:pb-0">
                <Link href={buildStudentsHref({ fieldId: row.field_id })} className="flex items-center justify-between gap-2 rounded-control px-1 py-1 hover:bg-muted/60">
                  <span className="truncate text-sm font-medium text-foreground">{row.name}</span>
                  <span className="inline-flex shrink-0 items-center gap-2 tabular-nums">
                    <span className="text-xs text-muted-foreground">{t("applications.appsCount", { count: row.applications_count })}</span>
                    <Badge tone="neutral">{format.number(row.students_count)}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function ScholarshipsCard({ scholarships }: { scholarships: AdminDashboardData["scholarships"] }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Award className="size-4 text-primary" aria-hidden="true" />
          <span>{t("scholarships.byScholarship")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {scholarships.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("empty.chart")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {scholarships.map((row) => (
              <li key={row.scholarship_id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <span className="inline-flex min-w-0 items-center gap-2">
                  {row.country_code ? (
                    <Link href={buildStudentsHref({ countryCode: row.country_code })} aria-label={row.country_code.toUpperCase()} className="shrink-0 rounded-sm hover:opacity-80">
                      <CountryFlag code={row.country_code} size="sm" />
                    </Link>
                  ) : null}
                  <Link href={buildStudentsHref({ scholarshipId: row.scholarship_id })} className="truncate text-sm font-medium text-foreground hover:text-primary hover:underline">
                    {row.name}
                  </Link>
                </span>
                <Link href={buildStudentsHref({ scholarshipId: row.scholarship_id })} className="shrink-0 rounded-badge hover:opacity-85">
                  <Badge tone="neutral" className="tabular-nums">{format.number(row.students_count)}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function DashboardApplicationsSection({ data }: { data: AdminDashboardData }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();

  const appMonthBars: ClickableBarDatum[] = data.applications.by_month.slice(-5).map((m) => ({
    id: m.month,
    label: formatYearMonth(m.month, format),
    value: m.applications_count,
    href: buildStudentsHref({ appStatus: "submitted" }),
  }));

  return (
    <section aria-label={t("applications.sectionLabel")} className="space-y-4">
      <h2 className="text-lg font-semibold text-foreground">{t("applications.sectionLabel")}</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ApplicationsStatusCard data={data.applications.by_status} />
        <TopUniversitiesCard data={data.applications.by_university} />
      </div>
      <ChartWrapper title={t("applications.byMonth")} subtitle={t("charts.last5Months")}>
        <ClickableChartBars rows={appMonthBars} emptyText={t("empty.chart")} fixedTone="chart-2" />
      </ChartWrapper>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <StudyFieldsCard fields={data.applications.most_used_fields} />
        <ScholarshipsCard scholarships={data.scholarships} />
      </div>
    </section>
  );
}
