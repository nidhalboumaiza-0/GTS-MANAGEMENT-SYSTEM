"use client";

import { FolderSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DocumentStatusBadge,
  FileStatusBadge,
  type FileStatus,
} from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ChartWrapper } from "@/components/ui/chart-wrapper";
import { CountryLabel } from "@/components/ui/country-flag";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface SampleStudentRow {
  id: string;
  name: string;
  countryCode: string;
  country: string;
  level: string;
  validatedCount: number;
  requiredCount: number;
  status: FileStatus;
}

function PreviewOverviewTab() {
  const t = useTranslations("preview");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("labels.cardTitle")}</CardTitle>
        <CardDescription>{t("labels.cardDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ProgressBar value={5} max={7} label={t("labels.progressLabel")} />
        <ProgressBar
          value={7}
          max={7}
          tone="success"
          label={t("labels.tabDocuments")}
        />
      </CardContent>
      <CardFooter>
        <FileStatusBadge status="open" />
      </CardFooter>
    </Card>
  );
}

export function PreviewTabsCard() {
  const t = useTranslations("preview");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("sections.cardsTabs")}</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">{t("labels.tabOverview")}</TabsTrigger>
            <TabsTrigger value="documents">
              {t("labels.tabDocuments")}
            </TabsTrigger>
            <TabsTrigger value="empty">{t("labels.tabEmpty")}</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">
            <PreviewOverviewTab />
          </TabsContent>
          <TabsContent value="documents">
            <div className="flex flex-wrap gap-2">
              <DocumentStatusBadge status="validated" />
              <DocumentStatusBadge status="to_translate" />
              <DocumentStatusBadge status="rejected" />
            </div>
          </TabsContent>
          <TabsContent value="empty">
            <EmptyState
              title={t("labels.emptyTitle")}
              description={t("labels.emptyDescription")}
              icon={<FolderSearch className="size-5" aria-hidden="true" />}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function buildSampleRows(t: (key: string) => string): SampleStudentRow[] {
  return [
    { id: "1", name: t("sampleRows.row1Name"), countryCode: "fr", country: t("countries.fr"), level: t("levels.master"), validatedCount: 5, requiredCount: 7, status: "open" },
    { id: "2", name: t("sampleRows.row2Name"), countryCode: "ch", country: t("countries.ch"), level: t("levels.master"), validatedCount: 7, requiredCount: 7, status: "completed" },
    { id: "3", name: t("sampleRows.row3Name"), countryCode: "es", country: t("countries.es"), level: t("levels.licence"), validatedCount: 6, requiredCount: 6, status: "archived" },
  ];
}

function buildSampleColumns(t: (key: string) => string): DataTableColumn<SampleStudentRow>[] {
  return [
    { key: "name", header: t("labels.colStudent"), cell: (r) => r.name, hideLabelOnMobile: true },
    { key: "country", header: t("labels.colCountry"), cell: (r) => <CountryLabel code={r.countryCode} name={r.country} size="sm" /> },
    { key: "level", header: t("labels.colLevel"), cell: (r) => r.level },
    { key: "progress", header: t("labels.colProgress"), numeric: true, cell: (r) => `${r.validatedCount}/${r.requiredCount}` },
    { key: "status", header: t("labels.colStatus"), cell: (r) => <FileStatusBadge status={r.status} /> },
  ];
}

export function PreviewTableSection() {
  const t = useTranslations("preview");
  return (
    <section className="space-y-3 text-start">
      <h2 className="text-base font-semibold text-foreground">{t("sections.table")}</h2>
      <DataTable
        columns={buildSampleColumns(t)}
        rows={buildSampleRows(t)}
        getRowKey={(row) => row.id}
        caption={t("sections.table")}
      />
    </section>
  );
}

export function PreviewChartSection() {
  const t = useTranslations("preview");
  const chartData = [
    { id: "fr", label: t("countries.fr"), value: 42, tone: "chart-1" as const },
    { id: "es", label: t("countries.es"), value: 28, tone: "chart-2" as const },
    { id: "it", label: t("countries.it"), value: 19, tone: "chart-3" as const },
    { id: "ro", label: t("countries.ro"), value: 14, tone: "chart-4" as const },
    { id: "ch", label: t("countries.ch"), value: 11, tone: "chart-5" as const },
  ];

  return (
    <section className="space-y-3 text-start">
      <h2 className="text-base font-semibold text-foreground">
        {t("sections.chart")}
      </h2>
      <ChartWrapper
        title={t("labels.chartTitle")}
        subtitle={t("labels.chartSubtitle")}
        data={chartData}
      />
    </section>
  );
}
