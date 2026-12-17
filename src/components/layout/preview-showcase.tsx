"use client";

import * as React from "react";
import { AlertTriangle, FilePlus2, FolderSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  DocumentStatusBadge,
  FileStatusBadge,
  type DocumentStatus,
  type FileStatus,
} from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ChartWrapper } from "@/components/ui/chart-wrapper";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { FormField, Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";

interface SampleStudentRow {
  id: string;
  name: string;
  country: string;
  level: string;
  validatedCount: number;
  requiredCount: number;
  status: FileStatus;
}

const DOCUMENT_STATUSES: DocumentStatus[] = [
  "missing",
  "received",
  "to_translate",
  "translated",
  "validated",
  "rejected",
];

const FILE_STATUSES: FileStatus[] = ["open", "completed", "archived"];

export function PreviewShowcase() {
  const t = useTranslations("preview");
  const tCommon = useTranslations("common");
  const { toast } = useToast();

  const [studentName, setStudentName] = React.useState("");
  const [country, setCountry] = React.useState("fr");
  const [level, setLevel] = React.useState("master");
  const [regDate, setRegDate] = React.useState("2026-12-17");
  const [files, setFiles] = React.useState<File[]>([]);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const countryOptions = [
    { value: "fr", label: t("countries.fr") },
    { value: "es", label: t("countries.es") },
    { value: "it", label: t("countries.it") },
    { value: "ro", label: t("countries.ro") },
    { value: "ch", label: t("countries.ch") },
  ];

  const sampleRows: SampleStudentRow[] = [
    {
      id: "1",
      name: t("sampleRows.row1Name"),
      country: t("countries.fr"),
      level: t("levels.master"),
      validatedCount: 5,
      requiredCount: 7,
      status: "open",
    },
    {
      id: "2",
      name: t("sampleRows.row2Name"),
      country: t("countries.ch"),
      level: t("levels.master"),
      validatedCount: 7,
      requiredCount: 7,
      status: "completed",
    },
    {
      id: "3",
      name: t("sampleRows.row3Name"),
      country: t("countries.es"),
      level: t("levels.licence"),
      validatedCount: 6,
      requiredCount: 6,
      status: "archived",
    },
  ];

  const columns: DataTableColumn<SampleStudentRow>[] = [
    {
      key: "name",
      header: t("labels.colStudent"),
      cell: (row) => row.name,
      hideLabelOnMobile: true,
    },
    {
      key: "country",
      header: t("labels.colCountry"),
      cell: (row) => row.country,
    },
    {
      key: "level",
      header: t("labels.colLevel"),
      cell: (row) => row.level,
    },
    {
      key: "progress",
      header: t("labels.colProgress"),
      numeric: true,
      cell: (row) => `${row.validatedCount}/${row.requiredCount}`,
    },
    {
      key: "status",
      header: t("labels.colStatus"),
      cell: (row) => <FileStatusBadge status={row.status} />,
    },
  ];

  const chartData = [
    { id: "fr", label: t("countries.fr"), value: 42, tone: "chart-1" as const },
    { id: "es", label: t("countries.es"), value: 28, tone: "chart-2" as const },
    { id: "it", label: t("countries.it"), value: 19, tone: "chart-3" as const },
    { id: "ro", label: t("countries.ro"), value: 14, tone: "chart-4" as const },
    { id: "ch", label: t("countries.ch"), value: 11, tone: "chart-5" as const },
  ];

  return (
    <div className="space-y-8">
      <div className="space-y-1 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t("heading")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("subheading")}</p>
      </div>

      {/* Buttons */}
      <Card>
        <CardHeader>
          <CardTitle>{t("sections.buttons")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button type="button">{t("labels.primary")}</Button>
          <Button type="button" variant="secondary">
            {t("labels.secondary")}
          </Button>
          <Button type="button" variant="outline">
            {t("labels.outline")}
          </Button>
          <Button type="button" variant="ghost">
            {t("labels.ghost")}
          </Button>
          <Button type="button" variant="destructive">
            {t("labels.destructive")}
          </Button>
          <Button type="button" disabled>
            {t("labels.disabled")}
          </Button>
        </CardContent>
      </Card>

      {/* Inputs, Select, Combobox, DatePicker */}
      <Card>
        <CardHeader>
          <CardTitle>{t("sections.inputs")}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <FormField
            id="preview-student-name"
            label={t("labels.studentName")}
            hint={t("labels.studentNameHint")}
            required
          >
            <Input
              id="preview-student-name"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder={t("labels.studentNamePlaceholder")}
            />
          </FormField>

          <FormField
            id="preview-passport-error"
            label={t("labels.passportErrorLabel")}
            error={t("labels.passportErrorMessage")}
          >
            <Input
              id="preview-passport-error"
              defaultValue={t("labels.passportErrorValue")}
              hasError
            />
          </FormField>

          <FormField id="preview-country" label={t("labels.countryLabel")}>
            <Combobox
              id="preview-country"
              options={countryOptions}
              value={country}
              onValueChange={setCountry}
              placeholder={t("labels.countryPlaceholder")}
            />
          </FormField>

          <FormField id="preview-level" label={t("labels.levelLabel")}>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger id="preview-level">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="licence">{t("levels.licence")}</SelectItem>
                <SelectItem value="master">{t("levels.master")}</SelectItem>
                <SelectItem value="doctorate">
                  {t("levels.doctorate")}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField id="preview-reg-date" label={t("labels.registrationDate")}>
            <DatePicker
              id="preview-reg-date"
              value={regDate}
              onValueChange={setRegDate}
            />
          </FormField>
        </CardContent>
      </Card>

      {/* Status Badges */}
      <Card>
        <CardHeader>
          <CardTitle>{t("sections.badges")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {DOCUMENT_STATUSES.map((status) => (
              <DocumentStatusBadge key={status} status={status} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {FILE_STATUSES.map((status) => (
              <FileStatusBadge key={status} status={status} />
            ))}
            <Badge tone="warning">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{t("labels.toastWarningTitle")}</span>
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Cards, Tabs & ProgressBar */}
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
              <Card>
                <CardHeader>
                  <CardTitle>{t("labels.cardTitle")}</CardTitle>
                  <CardDescription>
                    {t("labels.cardDescription")}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ProgressBar
                    value={5}
                    max={7}
                    label={t("labels.progressLabel")}
                  />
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

      {/* Responsive DataTable */}
      <section className="space-y-3 text-start">
        <h2 className="text-base font-semibold text-foreground">
          {t("sections.table")}
        </h2>
        <DataTable
          columns={columns}
          rows={sampleRows}
          getRowKey={(row) => row.id}
          caption={t("sections.table")}
        />
      </section>

      {/* Dialogs, ConfirmDialog, Toast */}
      <Card>
        <CardHeader>
          <CardTitle>{t("sections.overlays")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="outline">
                {t("labels.openDialog")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("labels.dialogTitle")}</DialogTitle>
                <DialogDescription>
                  {t("labels.dialogDescription")}
                </DialogDescription>
              </DialogHeader>
              <p className="mt-4 text-sm text-foreground">
                {t("labels.dialogBody")}
              </p>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                >
                  {tCommon("close")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button
            type="button"
            variant="destructive"
            onClick={() => setConfirmOpen(true)}
          >
            {t("labels.openConfirm")}
          </Button>

          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title={t("labels.confirmTitle")}
            description={t("labels.confirmDescription")}
            confirmLabel={t("labels.confirmAction")}
            onConfirm={() => {
              setConfirmOpen(false);
              toast({
                tone: "success",
                title: t("labels.toastSuccessTitle"),
                description: t("labels.toastSuccessDescription"),
              });
            }}
          />

          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              toast({
                tone: "success",
                title: t("labels.toastSuccessTitle"),
                description: t("labels.toastSuccessDescription"),
              })
            }
          >
            {t("labels.triggerToastSuccess")}
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              toast({
                tone: "warning",
                title: t("labels.toastWarningTitle"),
                description: t("labels.toastWarningDescription"),
              })
            }
          >
            {t("labels.triggerToastWarning")}
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              toast({
                tone: "danger",
                title: t("labels.toastDangerTitle"),
                description: t("labels.toastDangerDescription"),
              })
            }
          >
            {t("labels.triggerToastDanger")}
          </Button>
        </CardContent>
      </Card>

      {/* FileDropzone */}
      <Card>
        <CardHeader>
          <CardTitle>{t("sections.dropzone")}</CardTitle>
        </CardHeader>
        <CardContent>
          <FileDropzone files={files} onFilesChange={setFiles} />
        </CardContent>
      </Card>

      {/* EmptyState & Skeleton */}
      <Card>
        <CardHeader>
          <CardTitle>{t("sections.states")}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <EmptyState
            title={t("labels.emptyTitle")}
            description={t("labels.emptyDescription")}
            icon={<FilePlus2 className="size-5" aria-hidden="true" />}
            action={<Button type="button">{t("labels.emptyAction")}</Button>}
          />
          <div className="space-y-3 rounded-card border border-border bg-surface p-5">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-10 w-full" />
          </div>
        </CardContent>
      </Card>

      {/* ChartWrapper */}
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
    </div>
  );
}
